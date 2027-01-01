; What the Windows installer of Tauri does not do by itself.

; An AI client keeps horizon-mcp.exe open, and Windows does not write over a program that runs. It is closed before the
; app, or an agent could start the app again.
!macro NSIS_HOOK_PREINSTALL
  !insertmacro CheckIfAppIsRunning "$INSTDIR\horizon-mcp.exe" "${PRODUCTNAME}"
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro CheckIfAppIsRunning "$INSTDIR\horizon-mcp.exe" "${PRODUCTNAME}"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
  ${AndIf} $PassiveMode <> 1
  ${AndIf} $DeleteAppDataCheckboxState <> 1
    MessageBox MB_OK|MB_ICONINFORMATION "Your projects are still on this computer, in:$\n$APPDATA\${BUNDLEID}$\n$\nDelete this folder if you do not want them any more." /SD IDOK
  ${EndIf}
!macroend
