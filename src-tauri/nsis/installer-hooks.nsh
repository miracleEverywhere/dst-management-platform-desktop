; ---------------------------------------------------------------------------
; 安装器钩子（Tauri bundle.windows.nsis.installerHooks）
;
; 需求：安装前如果「饥荒管理平台」还在运行，要弹框提醒，并给出
;      「结束进程并继续安装」/「取消安装」两个明确选项。
;
; 为什么自己实现：
;   Tauri 模板自带的 CheckIfAppIsRunning 只会弹一个 OK/取消 的系统消息框
;   （"饥荒管理平台 正在运行！点击确定以终止运行。"），按钮文字并不能表达
;   "取消 = 取消安装"，所以这里在它**之前**插入自己的检测与对话框。
;
; 执行顺序（见生成的 installer.nsi 的 Section Install）：
;   1. !insertmacro NSIS_HOOK_PREINSTALL          ← 本文件
;   2. !insertmacro CheckIfAppIsRunning ...       ← Tauri 自带（兜底）
; 因此：
;   · 用户选「确定」→ 结束进程 → 自带检查发现进程已退出，不会二次弹框
;   · 用户选「取消」→ Quit，安装程序直接退出
;   · 静默安装（/S）→ 跳过本段，由自带检查静默结束进程
;   · 本段若因任何原因没跑（比如 tasklist 不可用）→ 自带检查仍然兜底
;
; 注意 1：本文件必须保存为「UTF-8 with BOM」。NSIS 3 只有见到 BOM 才按 UTF-8 解析，
;         否则中文会按系统 ANSI 代码页解读，提示内容变成乱码。
; 注意 2：这里**不能**用 LangString。hooks 文件被 include 在任何 LoadLanguageFile
;         之前，那时定义的语言字符串运行时取到的是空串 —— 实测对话框正文一片空白。
;         所以改成按运行时语言（$LANGUAGE）直接选字面量文案。
; ---------------------------------------------------------------------------

Var DmpTaskListOutput
Var DmpTaskListSearched

!macro NSIS_HOOK_PREINSTALL
  !insertmacro DMP_CLOSE_RUNNING_APP
!macroend

!macro DMP_CLOSE_RUNNING_APP
  !define DMPLineId ${__LINE__}

  ; 静默安装交给 Tauri 自带的检查（它会静默结束进程）
  ${IfNot} ${Silent}
    ; tasklist 输出里出现可执行文件名 = 进程在跑；
    ; 没匹配时输出的是「没有运行的任务匹配指定标准」之类的提示，不含文件名。
    nsExec::ExecToStack 'tasklist /FI "IMAGENAME eq ${MAINBINARYNAME}.exe" /NH /FO CSV'
    Pop $0
    Pop $DmpTaskListOutput

    nsis_tauri_utils::StrReplace "$DmpTaskListOutput" "${MAINBINARYNAME}.exe" ""
    Pop $DmpTaskListSearched

    ${If} $DmpTaskListSearched != $DmpTaskListOutput
      StrCmp $LANGUAGE ${LANG_SIMPCHINESE} dmp_prompt_zh_${DMPLineId}

      MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "「饥荒管理平台」is running, it must be closed before installing.$\n$\nOK: end the process and continue installing$\nCancel: cancel this installation" /SD IDOK IDOK dmp_kill_app_${DMPLineId} IDCANCEL dmp_cancel_install_${DMPLineId}
      Goto dmp_cancel_install_${DMPLineId}

      dmp_prompt_zh_${DMPLineId}:
      MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "「饥荒管理平台」正在运行，安装前需要先结束它。$\n$\n点「确定」：结束进程并继续安装$\n点「取消」：取消本次安装" /SD IDOK IDOK dmp_kill_app_${DMPLineId} IDCANCEL dmp_cancel_install_${DMPLineId}
      Goto dmp_cancel_install_${DMPLineId}

      dmp_cancel_install_${DMPLineId}:
        Quit

      dmp_kill_app_${DMPLineId}:
        nsExec::Exec 'taskkill /F /IM ${MAINBINARYNAME}.exe'
        Pop $0

        ; 给进程真正退出留一点时间，避免紧接着的自带检查又发现它还在
        Sleep 800

        ; 结束之后再确认一次：只有「进程确实还在」才报失败并退出安装。
        ; （极端情况下 taskkill 失败但它其实已经退出，这里会放行，不会把安装卡死）
        nsExec::ExecToStack 'tasklist /FI "IMAGENAME eq ${MAINBINARYNAME}.exe" /NH /FO CSV'
        Pop $0
        Pop $DmpTaskListOutput

        nsis_tauri_utils::StrReplace "$DmpTaskListOutput" "${MAINBINARYNAME}.exe" ""
        Pop $DmpTaskListSearched

        ${If} $DmpTaskListSearched != $DmpTaskListOutput
          StrCmp $LANGUAGE ${LANG_SIMPCHINESE} dmp_fail_zh_${DMPLineId}

          MessageBox MB_OK|MB_ICONSTOP "Could not end the 「饥荒管理平台」 process (insufficient permissions?).$\nPlease quit it manually and run the installer again."
          Quit

          dmp_fail_zh_${DMPLineId}:
          MessageBox MB_OK|MB_ICONSTOP "无法结束「饥荒管理平台」的进程（可能权限不足）。$\n请手动退出程序后重新运行安装包。"
          Quit
        ${EndIf}
    ${EndIf}
  ${EndIf}

  !undef DMPLineId
!macroend
