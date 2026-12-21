Unicode True
!include "MUI2.nsh"
Name "CHRONOS"
OutFile "CHRONOS-0.1.0-x64-setup.exe"
InstallDir "$LOCALAPPDATA\Programs\CHRONOS"
RequestExecutionLevel user
SetCompressor /SOLID lzma
Icon "..\apps\desktop\icons\icon.ico"
UninstallIcon "..\apps\desktop\icons\icon.ico"
VIProductVersion "0.1.0.0"
VIAddVersionKey "ProductName" "CHRONOS"
VIAddVersionKey "FileDescription" "CHRONOS Desktop Installer"
VIAddVersionKey "FileVersion" "0.1.0"
VIAddVersionKey "LegalCopyright" "CHRONOS contributors"
!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\CHRONOS.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Section
 SetShellVarContext current
 SetOutPath "$INSTDIR"
 File "/oname=CHRONOS.exe" "package\chronos-desktop.exe"
 File "/oname=chronos-cli.exe" "package\chronos.exe"
 File /nonfatal "package\WebView2Loader.dll"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateShortcut "$DESKTOP\CHRONOS.lnk" "$INSTDIR\CHRONOS.exe"
 CreateShortcut "$SMPROGRAMS\CHRONOS.lnk" "$INSTDIR\CHRONOS.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CHRONOSLab" "DisplayName" "CHRONOS Desktop"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CHRONOSLab" "DisplayVersion" "0.1.0"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CHRONOSLab" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CHRONOSLab" "DisplayIcon" "$INSTDIR\CHRONOS.exe"
 WriteRegStr HKCU "Software\Classes\ChronosLab.Project" "" "CHRONOS Project"
 WriteRegStr HKCU "Software\Classes\ChronosLab.Project\shell\open\command" "" '"$INSTDIR\CHRONOS.exe" "%1"'
 ReadRegStr $0 HKCU "Software\Classes\.chronos" ""
 StrCmp $0 "" 0 +2
 WriteRegStr HKCU "Software\Classes\.chronos" "" "ChronosLab.Project"
 ReadRegStr $0 HKCU "Software\Classes\chronos\shell\open\command" ""
 StrCmp $0 "" 0 +4
 WriteRegStr HKCU "Software\Classes\chronos" "" "URL:CHRONOS"
 WriteRegStr HKCU "Software\Classes\chronos" "URL Protocol" ""
 WriteRegStr HKCU "Software\Classes\chronos\shell\open\command" "" '"$INSTDIR\CHRONOS.exe" "%1"'
SectionEnd
Section "Uninstall"
 SetShellVarContext current
 Delete "$INSTDIR\CHRONOS.exe"
 Delete "$INSTDIR\chronos-cli.exe"
 Delete "$INSTDIR\WebView2Loader.dll"
 Delete "$INSTDIR\Uninstall.exe"
 Delete "$DESKTOP\CHRONOS.lnk"
 Delete "$SMPROGRAMS\CHRONOS.lnk"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CHRONOSLab"
 ReadRegStr $0 HKCU "Software\Classes\.chronos" ""
 StrCmp $0 "ChronosLab.Project" 0 +2
 DeleteRegValue HKCU "Software\Classes\.chronos" ""
 DeleteRegKey /ifempty HKCU "Software\Classes\.chronos"
 ReadRegStr $0 HKCU "Software\Classes\chronos\shell\open\command" ""
 StrCmp $0 '"$INSTDIR\CHRONOS.exe" "%1"' 0 +2
 DeleteRegKey HKCU "Software\Classes\chronos"
 DeleteRegKey HKCU "Software\Classes\ChronosLab.Project"
 RMDir "$INSTDIR"
SectionEnd
