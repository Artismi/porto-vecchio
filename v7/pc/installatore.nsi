; Porto Vecchio — l'installatore per Windows (NSIS), senza wine: si compila col makensis di Linux.
; Installa per l'utente (niente amministratore) in %LOCALAPPDATA%\Programs\Porto Vecchio, coi collegamenti e la disinstallazione.
Unicode true
!include "MUI2.nsh"
!define NOME "Porto Vecchio"
!define VERSIONE "7.0.0"
!define CHIAVE "Software\Microsoft\Windows\CurrentVersion\Uninstall\PortoVecchio"
Name "${NOME}"
OutFile "dist\PortoVecchio-Setup-${VERSIONE}.exe"
InstallDir "$LOCALAPPDATA\Programs\${NOME}"
InstallDirRegKey HKCU "Software\PortoVecchio" "Cartella"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
BrandingText "${NOME} ${VERSIONE}"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${NOME}.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Gioca adesso"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Italian"

Section "Gioco" SEC1
  SetOutPath "$INSTDIR"
  File /r "dist\win-unpacked\*.*"
  WriteUninstaller "$INSTDIR\Disinstalla.exe"
  CreateDirectory "$SMPROGRAMS\${NOME}"
  CreateShortcut "$SMPROGRAMS\${NOME}\${NOME}.lnk" "$INSTDIR\${NOME}.exe"
  CreateShortcut "$SMPROGRAMS\${NOME}\Disinstalla ${NOME}.lnk" "$INSTDIR\Disinstalla.exe"
  CreateShortcut "$DESKTOP\${NOME}.lnk" "$INSTDIR\${NOME}.exe"
  WriteRegStr HKCU "Software\PortoVecchio" "Cartella" "$INSTDIR"
  WriteRegStr HKCU "${CHIAVE}" "DisplayName" "${NOME}"
  WriteRegStr HKCU "${CHIAVE}" "DisplayVersion" "${VERSIONE}"
  WriteRegStr HKCU "${CHIAVE}" "Publisher" "${NOME}"
  WriteRegStr HKCU "${CHIAVE}" "DisplayIcon" "$INSTDIR\${NOME}.exe"
  WriteRegStr HKCU "${CHIAVE}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${CHIAVE}" "UninstallString" '"$INSTDIR\Disinstalla.exe"'
  WriteRegDWORD HKCU "${CHIAVE}" "NoModify" 1
  WriteRegDWORD HKCU "${CHIAVE}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\${NOME}.lnk"
  RMDir /r "$SMPROGRAMS\${NOME}"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${CHIAVE}"
  DeleteRegKey HKCU "Software\PortoVecchio"
  ; le partite salvate e la chiave dell'IA (in %APPDATA%\Porto Vecchio) restano: si tolgono a mano
SectionEnd
