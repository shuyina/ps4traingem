@echo off
setlocal
cd /d "C:\Users\Imperial\Desktop\COpy Kari\Trainer"

where git >nul 2>&1
if errorlevel 1 (
  echo Git tidak dijumpai dalam PATH. Sila install Git for Windows dahulu.
  pause
  exit /b 1
)

if not exist ".git" (
  git init
  git branch -M main
  git remote add origin https://github.com/shuyina/ps4traingem.git
) else (
  git remote set-url origin https://github.com/shuyina/ps4traingem.git
  git branch -M main
)

git config core.autocrlf false

if not exist ".gitattributes" (
  (
    echo * text=auto
    echo *.shn binary
    echo *.mc4 binary
    echo *.bat text eol=crlf
  ) > .gitattributes
)

git add -A

git rev-parse --verify HEAD >nul 2>&1
if errorlevel 1 (
  git commit -m "Initial commit PS4 trainer"
  if errorlevel 1 (
    echo Gagal buat commit awal. Semak git user.name dan user.email.
    pause
    exit /b 1
  )
) else (
  git diff --cached --quiet
  if errorlevel 1 (
    git commit -m "Update PS4 trainer"
    if errorlevel 1 (
      echo Gagal commit perubahan.
      pause
      exit /b 1
    )
  ) else (
    echo Tiada perubahan baharu untuk di-commit.
  )
)

git ls-remote --heads origin main | findstr /i "refs/heads/main" >nul
if not errorlevel 1 (
  git pull origin main --rebase --autostash
  if errorlevel 1 (
    echo Gagal pull/rebase dari origin/main. Sila semak konflik.
    pause
    exit /b 1
  )
)

git push -u origin main
if errorlevel 1 (
  echo Gagal push ke GitHub. Semak autentikasi / saiz fail ^> 100MB.
  pause
  exit /b 1
)

echo Push berjaya ke https://github.com/shuyina/ps4traingem
pause