import { embedTexts, labelFinding } from "@/lib/gemini";
import type { ExistingIssue, Finding } from "@/lib/types";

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

async function mapConcurrent<T, R>(
  values: T[],
  concurrency: number,
  mapper: (value: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(values.length);
  let nextIndex = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, values.length) }, async () => {
      while (nextIndex < values.length) {
        const index = nextIndex++;
        results[index] = await mapper(values[index], index);
      }
    }),
  );
  return results;
}

export async function deduplicateFindings(
  findings: Finding[],
  issues: ExistingIssue[],
): Promise<Finding[]> {
  if (findings.length === 0) {
    return findings;
  }
  const [findingEmbeddings, issueEmbeddings] = await Promise.all([
    embedTexts(
      findings.map(
        (finding) =>
          `${finding.title}\n${finding.description}\n${finding.file}\n${finding.suggested_fix}`,
      ),
      "RETRIEVAL_QUERY",
    ),
    embedTexts(
      issues.map((issue) => `${issue.title}\n${issue.body.slice(0, 6_000)}`),
    ),
  ]);
  return mapConcurrent(findings, 3, async (finding, index) => {
    const candidates = issues
      .map((issue, issueIndex) => ({
        issue,
        similarity: cosineSimilarity(
          findingEmbeddings[index],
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
    const label = await labelFinding(finding, candidates);
    return { ...finding, ...label };
  });
}
