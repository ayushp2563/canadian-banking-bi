// ============================================================================
// Power Query (M) Script: Clean & Standardize Raw Canadian Banking Transactions
// How to use in Excel:
//   Data -> Get Data -> From Other Sources -> Blank Query -> Advanced Editor
//   Paste this script, update FilePath to your local path, and click Done.
// ============================================================================
let
    FilePath = "C:\Users\Ayush\canadian-banking-bi-analytics\data\raw\raw_transactions.csv",

    Source = Csv.Document(
        File.Contents(FilePath),
        [Delimiter=",", Columns=8, Encoding=65001, QuoteStyle=QuoteStyle.None]
    ),
    PromotedHeaders = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),

    Trimmed = Table.TransformColumns(
        PromotedHeaders,
        {
            {"txn_id", Text.Trim, type text},
            {"txn_date", Text.Trim, type text},
            {"customer_id", Text.Trim, type text},
            {"branch_id", Text.Trim, type text},
            {"product_id", Text.Trim, type text},
            {"channel", Text.Trim, type text},
            {"status", Text.Trim, type text}
        }
    ),

    Deduplicated = Table.Distinct(Trimmed, {"txn_id"}),

    ParsedDates = Table.TransformColumns(
        Deduplicated,
        {
            {
                "txn_date",
                each
                    let
                        raw = _,
                        d1 = try Date.FromText(raw, "en-CA") otherwise null,
                        d2 = if d1 <> null then d1 else try Date.FromText(raw, "en-GB") otherwise null,
                        d3 = if d2 <> null then d2 else try Date.FromText(raw, "en-US") otherwise null
                    in
                        d3,
                type date
            }
        }
    ),

    TypedAmount = Table.TransformColumnTypes(ParsedDates, {{"amount_cad", Currency.Type}}),
    ValidAmounts = Table.SelectRows(TypedAmount, each [amount_cad] <> null and [amount_cad] > 0),

    CleanText = Table.TransformColumns(
        ValidAmounts,
        {
            {"channel", each if Text.Lower(_) = "atm" then "ATM" else Text.Proper(_), type text},
            {"status", Text.Proper, type text}
        }
    ),

    ImputedBranch = Table.ReplaceValue(
        CleanText,
        "",
        "BR001",
        Replacer.ReplaceValue,
        {"branch_id"}
    ),

    AddedYearMonth = Table.AddColumn(
        ImputedBranch,
        "Year_Month",
        each Date.ToText([txn_date], "yyyy-MM"),
        type text
    )
in
    AddedYearMonth
