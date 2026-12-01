import {
  embedTexts,
  labelFindingsBatch,
  type GeminiRetryHandler,
} from "@/lib/gemini";
import type { ExistingIssue, Finding } from "@/lib/types";

const MIN_CANDIDATE_SIMILARITY = 0.6;
const AUTO_DUPLICATE_SIMILARITY = 0.92;
const MAX_LABEL_BATCH_SIZE = 20;

export interface DedupeResult {
  findings: Finding[];
  warnings: string[];
}

function cosineSimilarity(left: number[], right: number[]): number {
  if (left.length !== right.length) {
    throw new Error("Embedding dimensions do not match.");
  }
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (let index = 0; index < left.length; index += 1) {
    dot += left[index] * right[index];
    leftNorm += left[index] ** 2;
    rightNorm += right[index] ** 2;
  }
  return leftNorm === 0 || rightNorm === 0
    ? 0
    : dot / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm));
}

export async function deduplicateFindings(
  findings: Finding[],
  issues: ExistingIssue[],
  onRetry?: GeminiRetryHandler,
): Promise<DedupeResult> {
  if (findings.length === 0) {
    return { findings, warnings: [] };
  }
  if (issues.length === 0) {
    return {
      findings: findings.map((finding) => ({ ...finding, status: "new" })),
      warnings: [],
    };
  }
  let findingEmbeddings: number[][];
  let issueEmbeddings: number[][];
  try {
    [findingEmbeddings, issueEmbeddings] = await Promise.all([
      embedTexts(
        findings.map(
          (finding) =>
            `${finding.title}\n${finding.description}\n${finding.file}\n${finding.suggested_fix}`,
        ),
        "RETRIEVAL_QUERY",
        onRetry,
      ),
      embedTexts(
        issues.map((issue) => `${issue.title}\n${issue.body.slice(0, 6_000)}`),
        "RETRIEVAL_DOCUMENT",
        onRetry,
      ),
    ]);
  } catch {
    return {
      findings: findings.map((finding) => ({ ...finding, status: "unchecked" })),
      warnings: [
        "Issue deduplication could not be completed; findings are marked unchecked.",
      ],
    };
  }

  const reviewedFindings: Finding[] = findings.map((finding, findingIndex) => {
    const rankedIssues = issues
      .map((issue, issueIndex) => ({
        issue,
        similarity: cosineSimilarity(
          findingEmbeddings[findingIndex],
          issueEmbeddings[issueIndex],
        ),
      }))
      .sort((left, right) => right.similarity - left.similarity)
      .slice(0, 3)
      .map(({ issue, similarity }) => ({
        number: issue.number,
        title: issue.title,
        body: issue.body.slice(0, 2_000),
        similarity,
      }));
    const bestMatch = rankedIssues[0];
    if (!bestMatch || bestMatch.similarity < MIN_CANDIDATE_SIMILARITY) {
      return { ...finding, status: "new" as const };
    }
    if (bestMatch.similarity > AUTO_DUPLICATE_SIMILARITY) {
      return {
        ...finding,
        status: "duplicate" as const,
        issue_number: bestMatch.number,
      };
    }
    return { ...finding, status: undefined };
  });

  const pendingLabels = reviewedFindings.flatMap((finding, finding_index) => {
    if (finding.status) return [];
    const candidates = issues
      .map((issue, issueIndex) => ({
        issue,
        similarity: cosineSimilarity(
          findingEmbeddings[finding_index],
          issueEmbeddings[issueIndex],
        ),
      }))
      .sort((left, right) => right.similarity - left.similarity)
      .slice(0, 3)
      .map(({ issue }) => ({
        number: issue.number,
        title: issue.title,
        body: issue.body.slice(0, 2_000),
      }));
    return [{ finding_index, finding, candidates }];
  });

  const warnings: string[] = [];
  let uncheckedCount = 0;
  for (let start = 0; start < pendingLabels.length; start += MAX_LABEL_BATCH_SIZE) {
    const batch = pendingLabels.slice(start, start + MAX_LABEL_BATCH_SIZE);
    try {
      const labels = await labelFindingsBatch(batch, onRetry);
      for (const label of labels) {
        reviewedFindings[label.finding_index] = {
          ...reviewedFindings[label.finding_index],
          status: label.status,
          issue_number: label.issue_number,
        };
      }
    } catch {
      for (const item of batch) {
        reviewedFindings[item.finding_index] = {
          ...reviewedFindings[item.finding_index],
          status: "unchecked",
        };
      }
      uncheckedCount += batch.length;
    }
  }

  if (uncheckedCount > 0) {
    warnings.push(
      `Deduplication could not be completed for ${uncheckedCount} finding${uncheckedCount === 1 ? "" : "s"}; they are marked unchecked.`,
    );
  }

  return { findings: reviewedFindings, warnings };
}
