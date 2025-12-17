import { Octokit } from "@octokit/rest";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

export async function autoCommitAndPush(params) {
  const {
    localPath,
    repo: repoName,
    branch: branchName,
    message: mess = null
  } = params;

  const octokit = new Octokit({
    auth: process.env.GITHUB_TOKEN
  });

  const owner = "Afnankazi";
  const repo = repoName;
  const branch = branchName;

  try {
    if (!process.env.GITHUB_TOKEN) {
      throw new Error("GitHub token missing in .env");
    }

    if (!fs.existsSync(localPath)) {
      throw new Error("File path does not exist");
    }

    const message = mess || `Auto-commit ${new Date().toISOString()}`;

    const files = getAllFiles(localPath);

    if (files.length === 0) {
      throw new Error("No files found to commit");
    }

    // 1️⃣ Get branch ref
    const { data: refData } = await octokit.rest.git.getRef({
      owner,
      repo,
      ref: `heads/${branch}`
    });

    const currentCommitSha = refData.object.sha;

    // 2️⃣ Get latest commit
    const { data: commitData } = await octokit.rest.git.getCommit({
      owner,
      repo,
      commit_sha: currentCommitSha
    });

    const baseTreeSha = commitData.tree.sha;

    // 3️⃣ Create blobs
    const treeItems = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const content = fs.readFileSync(file.path);

      if (!content || content.length === 0) continue;

      const { data: blobData } = await octokit.rest.git.createBlob({
        owner,
        repo,
        content: content.toString("base64"),
        encoding: "base64"
      });

      treeItems.push({
        path: file.relativePath,
        mode: "100644",
        type: "blob",
        sha: blobData.sha
      });

      if ((i + 1) % 10 === 0 || i === files.length - 1) {
        console.log(`Uploaded ${i + 1}/${files.length} files`);
      }
    }

    // 4️⃣ Create new tree
    const { data: newTree } = await octokit.rest.git.createTree({
      owner,
      repo,
      tree: treeItems,
      base_tree: baseTreeSha
    });

    // 5️⃣ Create commit
    const { data: newCommit } = await octokit.rest.git.createCommit({
      owner,
      repo,
      message,
      tree: newTree.sha,
      parents: [currentCommitSha]
    });

    // 6️⃣ Update branch ref
    await octokit.rest.git.updateRef({
      owner,
      repo,
      ref: `heads/${branch}`,
      sha: newCommit.sha,
      force: true
    });

    return {
      success: true,
      sha: newCommit.sha,
      message
    };

  } catch (error) {
    if (error.status === 401) {
      console.error("❌ GitHub token invalid");
    } else if (error.status === 404) {
      console.error("❌ Repo or branch not found");
    } else {
      console.error("❌ Error:", error.message);
    }
    throw error;
  }
}

function getAllFiles(dirPath, arrayOfFiles = [], basePath = dirPath) {
  const files = fs.readdirSync(dirPath);

  const ignoreList = [
    ".git",
    "node_modules",
    ".DS_Store",
    "dist",
    "build",
    ".env",
    ".env.local",
    "package-lock.json",
    "yarn.lock",
    "pnpm-lock.yaml"
  ];

  files.forEach((file) => {
    if (ignoreList.includes(file)) return;

    const filePath = path.join(dirPath, file);

    if (fs.statSync(filePath).isDirectory()) {
      getAllFiles(filePath, arrayOfFiles, basePath);
    } else {
      arrayOfFiles.push({
        path: filePath,
        relativePath: path
          .relative(basePath, filePath)
          .replace(/\\/g, "/")
      });
    }
  });

  return arrayOfFiles;
}

async function run() {
  try {
    const result = await autoCommitAndPush({
      localPath: "C:/Users/HP/Desktop/mcp-day1",
      repo: "mcp_final_2",
      branch: "main",
      message: "Initial auto commit from script"
    });

    console.log("✅ Commit success:", result);
  } catch (error) {
    console.error("❌ Failed to commit:", error.message);
  }
}

run();
