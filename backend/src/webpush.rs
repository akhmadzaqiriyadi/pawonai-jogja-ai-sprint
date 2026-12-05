use ring::{
    aead::{AES_128_GCM, Aad, LessSafeKey, Nonce, UnboundKey},
    agreement::{ECDH_P256, EphemeralPrivateKey, UnparsedPublicKey, agree_ephemeral},
    hkdf::{HKDF_SHA256, KeyType, Salt},
    rand::{SecureRandom, SystemRandom},
    signature::{ECDSA_P256_SHA256_FIXED_SIGNING, EcdsaKeyPair, KeyPair},
};
use serde::Serialize;

struct HkdfLen(usize);

impl KeyType for HkdfLen {
    fn len(&self) -> usize {
        self.0
    }
}

pub fn encode_base64url(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((triple >> 18) & 0x3F) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3F) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((triple >> 6) & 0x3F) as usize] as char);
        }
        if chunk.len() > 2 {
            out.push(TABLE[(triple & 0x3F) as usize] as char);
        }
    }
    out
}

pub fn decode_base64url(input: &str) -> Result<Vec<u8>, String> {
    let cleaned = input.trim().trim_end_matches('=');
    let mut buf = 0u32;
    let mut bits = 0u8;
    let mut out = Vec::with_capacity((cleaned.len() * 3) / 4);

    for b in cleaned.bytes() {
        let val = match b {
            b'A'..=b'Z' => b - b'A',
            b'a'..=b'z' => b - b'a' + 26,
            b'0'..=b'9' => b - b'0' + 52,
            b'-' | b'+' => 62,
            b'_' | b'/' => 63,
            _ => return Err(format!("Invalid base64url byte: {b}")),
        };
        buf = (buf << 6) | (val as u32);
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push(((buf >> bits) & 0xFF) as u8);
        }
    }
    Ok(out)
}

#[derive(Debug, Clone)]
pub struct VapidKeyMaterial {
    pub public_key_b64url: String,
    pub private_pkcs8_b64url: String,
}

pub fn generate_vapid_keypair() -> Result<VapidKeyMaterial, String> {
    let rng = SystemRandom::new();
    let pkcs8 = EcdsaKeyPair::generate_pkcs8(&ECDSA_P256_SHA256_FIXED_SIGNING, &rng)
        .map_err(|_| "Failed to generate VAPID P-256 keypair".to_string())?;
    let pair = EcdsaKeyPair::from_pkcs8(&ECDSA_P256_SHA256_FIXED_SIGNING, pkcs8.as_ref(), &rng)
        .map_err(|_| "Failed to parse generated VAPID keypair".to_string())?;
    Ok(VapidKeyMaterial {
        public_key_b64url: encode_base64url(pair.public_key().as_ref()),
        private_pkcs8_b64url: encode_base64url(pkcs8.as_ref()),
    })
}

#[derive(Serialize)]
struct VapidJwtHeader<'a> {
    typ: &'a str,
    alg: &'a str,
}

#[derive(Serialize)]
struct VapidJwtClaims<'a> {
    aud: &'a str,
    exp: i64,
    sub: &'a str,
}

pub fn extract_origin(endpoint: &str) -> Result<String, String> {
    let scheme_end = endpoint
        .find("://")
        .ok_or_else(|| "Invalid push endpoint URL".to_string())?;
    let rest = &endpoint[scheme_end + 3..];
    let host_end = rest.find('/').unwrap_or(rest.len());
    Ok(endpoint[..scheme_end + 3 + host_end].to_string())
}

pub fn sign_vapid_jwt(
    endpoint: &str,
    subject: &str,
    private_pkcs8_b64url: &str,
) -> Result<String, String> {
    let aud = extract_origin(endpoint)?;
    let exp = chrono::Utc::now().timestamp() + 12 * 3600;
    let header_json = serde_json::to_vec(&VapidJwtHeader {
        typ: "JWT",
        alg: "ES256",
    })
    .map_err(|e| e.to_string())?;
    let claims_json = serde_json::to_vec(&VapidJwtClaims {
        aud: &aud,
        exp,
        sub: subject,
    })
    .map_err(|e| e.to_string())?;

    let signing_input = format!(
        "{}.{}",
        encode_base64url(&header_json),
        encode_base64url(&claims_json)
    );

    let pkcs8_bytes = decode_base64url(private_pkcs8_b64url)?;
    let rng = SystemRandom::new();
    let pair = EcdsaKeyPair::from_pkcs8(&ECDSA_P256_SHA256_FIXED_SIGNING, &pkcs8_bytes, &rng)
        .map_err(|_| "Invalid VAPID private key".to_string())?;
    let sig = pair
        .sign(&rng, signing_input.as_bytes())
        .map_err(|_| "Failed to sign VAPID JWT".to_string())?;

    Ok(format!(
        "{signing_input}.{}",
        encode_base64url(sig.as_ref())
    ))
}

fn hkdf_expand(
    salt_bytes: &[u8],
    ikm: &[u8],
    info: &[u8],
    out_len: usize,
) -> Result<Vec<u8>, String> {
    let salt = Salt::new(HKDF_SHA256, salt_bytes);
    let prk = salt.extract(ikm);
    let info_slices = [info];
    let okm = prk
        .expand(&info_slices, HkdfLen(out_len))
        .map_err(|_| "HKDF expand failed".to_string())?;
    let mut out = vec![0u8; out_len];
    okm.fill(&mut out)
        .map_err(|_| "HKDF fill failed".to_string())?;
    Ok(out)
}

/// Encrypts a Web Push payload using RFC 8291 (`aes128gcm`).
pub fn encrypt_rfc8291_aes128gcm(
    client_p256dh_b64url: &str,
    client_auth_b64url: &str,
    payload: &[u8],
) -> Result<Vec<u8>, String> {
    let client_pub_bytes = decode_base64url(client_p256dh_b64url)?;
    let client_auth_bytes = decode_base64url(client_auth_b64url)?;
    if client_pub_bytes.len() != 65 || client_auth_bytes.len() != 16 {
        return Err("Invalid Web Push subscription key lengths".to_string());
    }

    let rng = SystemRandom::new();
    let eph_priv = EphemeralPrivateKey::generate(&ECDH_P256, &rng)
        .map_err(|_| "Failed to generate ephemeral ECDH key".to_string())?;
    let eph_pub = eph_priv
        .compute_public_key()
        .map_err(|_| "Failed to compute ephemeral public key".to_string())?;
    let eph_pub_bytes = eph_pub.as_ref();

    let mut salt = [0u8; 16];
    rng.fill(&mut salt)
        .map_err(|_| "Failed to generate random salt".to_string())?;

    let client_peer = UnparsedPublicKey::new(&ECDH_P256, &client_pub_bytes);
    let shared_secret = agree_ephemeral(eph_priv, &client_peer, |secret| secret.to_vec())
        .map_err(|_| "ECDH key agreement failed".to_string())?;

    let mut key_info = Vec::with_capacity(14 + client_pub_bytes.len() + eph_pub_bytes.len());
    key_info.extend_from_slice(b"WebPush: info\x00");
    key_info.extend_from_slice(&client_pub_bytes);
    key_info.extend_from_slice(eph_pub_bytes);

    let ikm = hkdf_expand(&client_auth_bytes, &shared_secret, &key_info, 32)?;
    let cek = hkdf_expand(&salt, &ikm, b"Content-Encoding: aes128gcm\x00", 16)?;
    let nonce_bytes = hkdf_expand(&salt, &ikm, b"Content-Encoding: nonce\x00", 12)?;

    let unbound = UnboundKey::new(&AES_128_GCM, &cek)
        .map_err(|_| "Failed to create AES-128-GCM key".to_string())?;
    let aead_key = LessSafeKey::new(unbound);
    let nonce = Nonce::try_assume_unique_for_key(&nonce_bytes)
        .map_err(|_| "Invalid AES-128-GCM nonce".to_string())?;

    let mut in_out = Vec::with_capacity(payload.len() + 1 + 16);
    in_out.extend_from_slice(payload);
    in_out.push(0x02); // final record delimiter

    aead_key
        .seal_in_place_append_tag(nonce, Aad::empty(), &mut in_out)
        .map_err(|_| "AES-128-GCM seal failed".to_string())?;

    let mut body = Vec::with_capacity(16 + 4 + 1 + eph_pub_bytes.len() + in_out.len());
    body.extend_from_slice(&salt);
    body.extend_from_slice(&4096u32.to_be_bytes());
    body.push(eph_pub_bytes.len() as u8);
    body.extend_from_slice(eph_pub_bytes);
    body.extend_from_slice(&in_out);
    Ok(body)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn vapid_jwt_and_rfc8291_encryption_roundtrip() {
        let vapid = generate_vapid_keypair().expect("vapid keypair");
        assert_eq!(
            decode_base64url(&vapid.public_key_b64url).unwrap().len(),
            65
        );

        let jwt = sign_vapid_jwt(
            "https://fcm.googleapis.com/fcm/send/test-sub",
            "mailto:admin@pawonai.id",
            &vapid.private_pkcs8_b64url,
        )
        .expect("signed jwt");
        assert_eq!(jwt.split('.').count(), 3);

        let rng = SystemRandom::new();
        let client_priv = EphemeralPrivateKey::generate(&ECDH_P256, &rng).unwrap();
        let client_pub = client_priv.compute_public_key().unwrap();
        let mut auth = [0u8; 16];
        rng.fill(&mut auth).unwrap();

        let encrypted = encrypt_rfc8291_aes128gcm(
            &encode_base64url(client_pub.as_ref()),
            &encode_base64url(&auth),
            br#"{"title":"PawonAI","message":"Stok menipis"}"#,
        )
        .expect("encrypted aes128gcm");
        assert!(encrypted.len() > 86);
        assert_eq!(encrypted[20], 65);
    }
}
