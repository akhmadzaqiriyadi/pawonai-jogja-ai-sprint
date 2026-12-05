import { afterEach, describe, expect, it } from "bun:test";
import { resolveApiBaseUrl } from "./api";

describe("resolveApiBaseUrl", () => {
  const originalUrl = process.env.NEXT_PUBLIC_API_URL;

  afterEach(() => {
    if (originalUrl === undefined) {
      delete process.env.NEXT_PUBLIC_API_URL;
    } else {
      process.env.NEXT_PUBLIC_API_URL = originalUrl;
    }
  });

  it("returns empty string when NEXT_PUBLIC_API_URL is unset", () => {
    delete process.env.NEXT_PUBLIC_API_URL;
    expect(resolveApiBaseUrl()).toBe("");
  });

  it("strips trailing slashes from configured API URL", () => {
    process.env.NEXT_PUBLIC_API_URL = "http://127.0.0.1:8080///";
    expect(resolveApiBaseUrl()).toBe("http://127.0.0.1:8080");
  });
});
