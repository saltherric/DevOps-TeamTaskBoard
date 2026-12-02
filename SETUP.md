# Haysan's setup — Claude Code builds Team Task Board

About 15 minutes, once. After that Claude Code works phase by phase and only stops for
secrets, the cloud VM and PR merges.

## 1. Open Docker Desktop
- Start Docker Desktop and wait for **"Engine running"**.
- Keep it open whenever Claude is working. It needs Docker in almost every phase.
- Settings → General → turn on **"Start Docker Desktop when you sign in"** so you don't forget.

## 2. Check your tools (PowerShell)
```powershell
node -v; git --version; gh --version; docker version; claude --version
```
Install anything missing:
```powershell
winget install OpenJS.NodeJS.LTS     # need v20.x or newer; v20 is the course default
winget install GitHub.cli
winget install Git.Git
```
Claude Code: see https://code.claude.com/docs/en/overview
Claude will re-check everything in its first session anyway.

## 3. Log in (you do this, never Claude)
```powershell
git config --global user.name  "Haysansan"
git config --global user.email "haysan.eang@gmail.com"
gh auth login        # GitHub.com → HTTPS → Login with a web browser
docker login -u iamsansan    # paste a Docker Hub access token as the password
```
To create the Docker Hub token: hub.docker.com → Account settings → Personal access tokens →
Read & Write.

## 4. Drop the kit into your cloned repo
Unzip `team-task-board-kit.zip`, then copy its contents into the root of your
`DevOps-Project-` folder, next to `.git`:
```
DevOps-Project-/
├── CLAUDE.md
├── .claude/settings.json
└── .githooks/commit-msg
```
Then, from inside that folder:
```powershell
git config core.hooksPath .githooks
git pull
```

## 5. Ask saltherric (the repo owner) for 3 things
1. Make sure you're a collaborator with **Write** (or **Admin**) access.
2. **Branch protection on `main`**: require a pull request and passing status checks,
   with **required approvals = 0**. GitHub never lets the author approve their own PR,
   and every PR here is opened under your account. You approve by letting Claude
   run the merge.
3. Or simply make you an **Admin**, so you can set the secrets and branch rules yourself.

## 6. Start Claude Code
```powershell
cd path\to\DevOps-Project-
claude
```
First message:
> Read CLAUDE.md. Do the first-session environment check and the repo inspection, then
> create docs/PROGRESS.md and start Phase 0. Keep going phase by phase.

Every later session:
> Continue from docs/PROGRESS.md.

## 7. What Claude will ask you for (and when)
| When | You do |
|---|---|
| End of each PR | Claude asks to run `gh pr merge`. Choose **Yes** to approve, **No** to hold |
| Phase 4 (CI/CD) | Run the `gh secret set ...` commands it gives you and type the values yourself |
| Phase 5 (cloud) | Answer whether you have student credits, pick a provider/region, create the VM |
| Phase 7 (report) | Paste screenshots wherever `docs/REPORT.md` says `[SCREENSHOT: …]` |

Never paste tokens or passwords into the Claude chat. Type them only into the commands it gives you.

## 8. Verify your commits are yours
```powershell
git log --format="%an <%ae> | %s" -5
```
You should see only `Haysansan`, with no Co-Authored-By lines. On GitHub, each commit shows only your avatar.
