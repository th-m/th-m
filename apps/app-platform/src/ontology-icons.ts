import { automaticTableIcon, iconSearchTerms, tableIconFallback } from "./table-icon-search";
import type { TablerIndex } from "./table-icon-search";

export const entityIconFallback = "box-multiple";

const platformIcons: Record<string, string> = {
  "tenant": "building-community",
  "principal": "user",
  "membership": "users-group",
  "repository": "brand-git",
  "aws target": "cloud",
  "project": "folder",
  "environment": "git-branch",
  "template version": "versions",
  "deployment": "rocket",
  "operation": "activity",
  "audit event": "clipboard-list",
  "dispatch request": "send",
  "resource binding": "link",
  "infrastructure draft": "topology-star",
  "draft node": "box",
  "draft link": "arrows-right-left",
  "promoted graph": "git-pull-request",
  "node settings": "settings",
  "stack template revision": "file-code",
  "design system revision": "palette",
  "approved api artifact": "file-check",
  "api operation": "api",
  "ui draft": "browser",
  "ui module": "components",
  "project ontology": "sitemap",
  "project erd": "database",
  "database block link": "database-share",
};

export function automaticEntityIcon(index: TablerIndex, name: string) {
  const key = iconSearchTerms(name).join(" ");
  const platformIcon = platformIcons[key];
  if (platformIcon && index.some(({ id }) => id === platformIcon)) return platformIcon;
  const match = automaticTableIcon(index, name);
  return match === tableIconFallback ? entityIconFallback : match;
}
