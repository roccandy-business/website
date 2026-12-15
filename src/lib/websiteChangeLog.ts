import "server-only";
import { unstable_cache } from "next/cache";

const GITHUB_COMMITS_URL =
  "https://api.github.com/repos/roccandy/website/commits?per_page=50";

type GitHubCommit = {
  sha: string;
  html_url: string;
  commit?: {
    message?: string;
    author?: {
      name?: string;
      date?: string;
    };
  };
  author?: {
    login?: string;
  } | null;
};

export type WebsiteCodeChange = {
  id: string;
  url: string;
  summary: string;
  author: string;
  committedAt: string;
};

function mapCommit(commit: GitHubCommit): WebsiteCodeChange | null {
  const summary = commit.commit?.message?.split("\n")[0]?.trim();
  const committedAt = commit.commit?.author?.date;
  if (!commit.sha || !commit.html_url || !summary || !committedAt) return null;

  return {
    id: commit.sha,
    url: commit.html_url,
    summary,
    author: commit.author?.login?.trim() || commit.commit?.author?.name?.trim() || "Unknown author",
    committedAt,
  };
}

/** Latest commits on the website's default GitHub branch. */
export const listRecentWebsiteCodeChanges = unstable_cache(
  async (): Promise<WebsiteCodeChange[]> => {
    const response = await fetch(GITHUB_COMMITS_URL, {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
    if (!response.ok) {
      throw new Error("Website code changes could not be loaded.");
    }

    const commits = (await response.json()) as GitHubCommit[];
    return commits.map(mapCommit).filter((commit): commit is WebsiteCodeChange => Boolean(commit));
  },
  ["website-code-changes-v1"],
  { revalidate: 60 },
);
