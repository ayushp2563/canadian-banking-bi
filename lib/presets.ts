import fs from "node:fs";
import { ADVANCED_SQL_PATH } from "@/lib/paths";

export type SqlPreset = {
  id: string;
  title: string;
  sql: string;
};

export function loadSqlPresets(): SqlPreset[] {
  const text = fs.readFileSync(ADVANCED_SQL_PATH, "utf8");
  const blocks = text.split("-- >>> ").slice(1);
  return blocks.map((block, index) => {
    const newline = block.indexOf("\n");
    const header = block.slice(0, newline).trim();
    const sql = block.slice(newline + 1).trim();
    return {
      id: `q${index + 1}`,
      title: header.replace(/^QUERY\s+\d+:\s*/i, ""),
      sql,
    };
  });
}
