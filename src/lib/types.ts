export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type FindingStatus = "new" | "duplicate" | "related" | "unchecked";

export interface Finding {
  title: string;
  severity: Severity;
  file: string;
  lines: string;
  description: string;
  suggested_fix: string;
  status?: FindingStatus;
  issue_number?: number;
}

export interface RepositoryFile {
  path: string;
  content: string;
}

export interface ExistingIssue {
  number: number;
  title: string;
  body: string;
  html_url: string;
}

export interface ScanProgress {
  type: "progress" | "complete" | "error";
  message?: string;
  findings?: Finding[];
  repo?: string;
  scannedFiles?: number;
  warnings?: string[];
}
