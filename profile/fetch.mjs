import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await readFile(resolve(root, 'profile/config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('GITHUB_TOKEN is not set; skipping GitHub data fetch.');
  process.exit(0);
}

const year = new Date().getUTCFullYear();
const login = config.username;
const query = `
  query ProfileData(
    $login: String!
    $from: DateTime!
    $to: DateTime!
    $pullRequestQuery: String!
    $issueQuery: String!
  ) {
    user(login: $login) {
      id
      login
      name
      followers(first: 1) {
        totalCount
      }
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
            }
          }
        }
      }
      repositories(
        first: 100
        ownerAffiliations: OWNER
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        totalCount
        nodes {
          name
          url
          description
          stargazerCount
          primaryLanguage {
            name
          }
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
              }
            }
          }
        }
      }
    }
    pullRequests: search(query: $pullRequestQuery, type: ISSUE, first: 10) {
      issueCount
      edges {
        node {
          ... on PullRequest {
            title
            url
            createdAt
          }
        }
      }
    }
    issues: search(query: $issueQuery, type: ISSUE, first: 10) {
      issueCount
      edges {
        node {
          ... on Issue {
            title
            url
            createdAt
          }
        }
      }
    }
  }
`;

const response = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'profile-cards'
  },
  body: JSON.stringify({
    query,
    variables: {
      login,
      from: `${year}-01-01T00:00:00Z`,
      to: `${year}-12-31T23:59:59Z`,
      pullRequestQuery: `author:${login} is:pr`,
      issueQuery: `author:${login} is:issue`
    }
  })
});

if (!response.ok) {
  throw new Error(`GitHub GraphQL request failed with HTTP ${response.status}`);
}

const payload = await response.json();
if (payload.errors?.length) {
  throw new Error(`GitHub GraphQL request failed: ${payload.errors.map((error) => error.message).join('; ')}`);
}

const user = payload.data?.user;
if (!user) {
  throw new Error(`GitHub user "${login}" was not found or is not accessible.`);
}

const repositories = user.repositories.nodes;
const languageSizes = {};
for (const repository of repositories) {
  for (const { size, node } of repository.languages.edges) {
    languageSizes[node.name] = (languageSizes[node.name] ?? 0) + size;
  }
}

const calendar = user.contributionsCollection.contributionCalendar;
const data = {
  fetchedAt: new Date().toISOString(),
  sample: false,
  year,
  username: user.login,
  followers: user.followers.totalCount,
  stats: {
    commits: user.contributionsCollection.totalCommitContributions,
    pullRequests: payload.data.pullRequests.issueCount,
    issues: payload.data.issues.issueCount,
    stars: repositories.reduce((total, repository) => total + repository.stargazerCount, 0),
    repositories: user.repositories.totalCount
  },
  totalContributions: calendar.totalContributions,
  contributionWeeks: calendar.weeks.map((week) => week.contributionDays),
  languageSizes,
  repositories: repositories.map((repository) => ({
    name: repository.name,
    url: repository.url,
    description: repository.description,
    stars: repository.stargazerCount,
    language: repository.primaryLanguage?.name ?? null
  })),
  pullRequests: payload.data.pullRequests.edges.map(({ node }) => ({
    title: node.title,
    url: node.url,
    createdAt: node.createdAt
  })),
  issues: payload.data.issues.edges.map(({ node }) => ({
    title: node.title,
    url: node.url,
    createdAt: node.createdAt
  }))
};

const outputPath = resolve(root, 'profile/data/github.json');
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(data, null, 2)}\n`);
console.log(`Saved public GitHub data to ${outputPath}`);
