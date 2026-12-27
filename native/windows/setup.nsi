Unicode true
Name "NetVibeFactory Staging"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\NetVibeFactory-Staging"
OutFile "dist\Factory-Staging-Setup.exe"
SetCompressor zlib
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
Section
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "dist\win-unpacked\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortCut "$SMPROGRAMS\NetVibeFactory Staging.lnk" "$INSTDIR\NetVibeFactory Staging.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\NetVibeFactory-Staging" "DisplayName" "NetVibeFactory Staging"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\NetVibeFactory-Staging" "UninstallString" '$\"$INSTDIR\Uninstall.exe$\"'
SectionEnd
Section "Uninstall"
  SetShellVarContext current
  Delete "$SMPROGRAMS\NetVibeFactory Staging.lnk"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\NetVibeFactory-Staging"
  !include "dist\remove-files.nsh"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
