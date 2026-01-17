import { execSync } from 'child_process';

export interface ParsedCommit {
  hash: string;
  author: string;
  email: string;
  date: Date;
  message: string;
}

const COMMIT_DELIMITER = '---COMMIT---';
const FIELD_DELIMITER = '|||';

export function parseGitLog(repoPath: string, limit = 100, since?: string): ParsedCommit[] {
  try {
    const format = `${COMMIT_DELIMITER}%H${FIELD_DELIMITER}%an${FIELD_DELIMITER}%ae${FIELD_DELIMITER}%aI${FIELD_DELIMITER}%s`;
    const sinceArg = since ? ` --since="${since}"` : '';
    const output = execSync(
      `git log --format="${format}" -n ${limit}${sinceArg}`,
      { cwd: repoPath, encoding: 'utf-8', timeout: 5000 }
    );

    const commits: ParsedCommit[] = [];
    const entries = output.split(COMMIT_DELIMITER).filter(Boolean);

    for (const entry of entries) {
      const [hash, author, email, dateStr, message] = entry.trim().split(FIELD_DELIMITER);
      if (hash && author && email && dateStr && message) {
        commits.push({
          hash,
          author,
          email,
          date: new Date(dateStr),
          message
        });
      }
    }

    return commits;
  } catch (err) {
    return [];
  }
}
