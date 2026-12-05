"use client";

import {
  getActivityActionMeta,
  getActivityTypeMeta,
  type ActivityBadgeStyle,
} from "@/types/pawonai";

function PillBadge({ meta }: { meta: ActivityBadgeStyle }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        fontSize: 10,
        fontWeight: 700,
        letterSpacing: "0.02em",
        lineHeight: 1,
        padding: "3px 7px",
        borderRadius: 999,
        color: meta.color,
        background: meta.bg,
        border: `1px solid ${meta.border}`,
        whiteSpace: "nowrap",
      }}
    >
      {meta.label}
    </span>
  );
}

interface ActivityBadgesProps {
  type: string;
  title: string;
  showAction?: boolean;
}

/** Shared color-coded domain category and action pills for activity rows & detail screens. */
export function ActivityBadges({ type, title, showAction = true }: ActivityBadgesProps) {
  const typeMeta = getActivityTypeMeta(type);
  const actionMeta = getActivityActionMeta(title);

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
      <PillBadge meta={typeMeta} />
      {showAction && <PillBadge meta={actionMeta} />}
    </span>
  );
}

