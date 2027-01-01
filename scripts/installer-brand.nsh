; Keep the standard electron-builder install and update flow.
!macro customWelcomePage
  !insertmacro skipPageIfUpdated
  !define MUI_WELCOMEPAGE_TITLE "Welcome to MCUSTOCK AI"
  !define MUI_WELCOMEPAGE_TEXT "Set up your creative workspace.$\r$\n$\r$\nThe installer will guide you through the remaining steps."
  !define MUI_FINISHPAGE_TITLE "MCUSTOCK AI is ready"
  !define MUI_FINISHPAGE_TEXT "Setup has completed. You can now open your creative workspace."
  !insertmacro MUI_PAGE_WELCOME
!macroend
