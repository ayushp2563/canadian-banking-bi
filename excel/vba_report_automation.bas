Attribute VB_Name = "BankingReportAutomation"
Option Explicit

' =============================================================================
' Canadian Retail Banking Executive Report - VBA Automation Module
' How to import:
'   1. Open excel/Canadian_Banking_Executive_Report.xlsx
'   2. Press Alt + F11 -> File -> Import File -> select this .bas file
'   3. Save workbook as .xlsm (Excel Macro-Enabled Workbook)
'   4. Press Alt + F8 -> Run "RefreshAndExportExecutiveReport"
' =============================================================================

Public Sub RefreshAndExportExecutiveReport()
    Dim wsDash As Worksheet
    Dim ws As Worksheet
    Dim pt As PivotTable
    Dim pdfPath As String
    Dim dateStamp As String

    On Error GoTo ErrHandler
    Application.ScreenUpdating = False
    Application.DisplayAlerts = False

    ThisWorkbook.RefreshAll
    DoEvents

    For Each ws In ThisWorkbook.Worksheets
        For Each pt In ws.PivotTables
            pt.RefreshTable
        Next pt
    Next ws

    Application.CalculateFullRebuild

    Set wsDash = ThisWorkbook.Worksheets("Executive_KPI_Dashboard")
    wsDash.Range("H2").Value = Format(Now, "yyyy-mm-dd hh:nn")

    ThisWorkbook.Worksheets("Branch_Product_Summary").Columns("A:J").AutoFit
    ThisWorkbook.Worksheets("Transactions_Sample").Columns("A:O").AutoFit

    With wsDash.PageSetup
        .Orientation = xlLandscape
        .Zoom = False
        .FitToPagesWide = 1
        .FitToPagesTall = 1
        .CenterHorizontally = True
    End With

    dateStamp = Format(Date, "yyyymmdd")
    pdfPath = ThisWorkbook.Path & Application.PathSeparator & _
              "Canadian_Banking_Executive_Report_" & dateStamp & ".pdf"

    wsDash.ExportAsFixedFormat _
        Type:=xlTypePDF, _
        Filename:=pdfPath, _
        Quality:=xlQualityStandard, _
        IncludeDocProperties:=True, _
        IgnorePrintAreas:=False, _
        OpenAfterPublish:=False

    Application.DisplayAlerts = True
    Application.ScreenUpdating = True

    MsgBox "Executive report refreshed and exported to PDF:" & vbCrLf & pdfPath, _
           vbInformation, "Banking Report Automation"
    Exit Sub

ErrHandler:
    Application.DisplayAlerts = True
    Application.ScreenUpdating = True
    MsgBox "Automation error (" & Err.Number & "): " & Err.Description, _
           vbCritical, "Banking Report Automation"
End Sub
