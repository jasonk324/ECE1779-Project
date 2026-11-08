# Committing and Merging into Main

Replace `your_dev_branch`, the file paths, and the commit message with your own values.

## 1. Commit and push your development branch

Run these commands while on your development branch:

```bash
git status
git add "path/to/file" "path/to/another/file"
git commit -m "Describe your changes"
git push -u origin your_dev_branch
```

Make sure any remaining local changes are committed or stashed before switching branches.

## 2. Switch to main and update it

```bash
git switch main
git pull --ff-only origin main
```

If the pull fails, resolve the branch divergence before continuing.

## 3. Merge your development branch

```bash
git merge your_dev_branch
```

If there are merge conflicts, resolve them in the affected files, then stage those files and complete the merge:

```bash
git add "path/to/resolved/file"
git commit
```

Run the project's relevant checks before pushing.

## 4. Push main to the remote

```bash
git push origin main
```

If `main` is protected, open a pull request from your development branch into `main` instead of merging and pushing directly.

## 5. Return to your development branch

```bash
git switch your_dev_branch
```
