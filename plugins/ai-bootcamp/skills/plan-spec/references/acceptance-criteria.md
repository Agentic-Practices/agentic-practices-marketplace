# Acceptance criteria

Read this before writing acceptance criteria in `plan-spec`.

The standard is Dave Farley's, from *Continuous Delivery*: acceptance criteria are written
from outside the system, in the language the business already uses, and they are executable
specifications: a reviewer can look at one and say, without argument, whether a case should go
through or be stopped.

The examples below are small-business examples on purpose. The owner writing these documents
runs a workshop, a bakery, a design studio or a bookkeeping practice. Their criteria should
read like their business, not like software.

## Core rules

1. Write from the outside, from the point of view of the person or business receiving the
   output — the customer who gets the quote, the accountant who gets the statements, the
   payroll clerk who gets the time report.
2. Describe **what** happens, not **how** it is done. No mention of files being parsed,
   scripts running, or where data is stored.
3. Use the words the business already uses. If they say "trade price", write "trade price",
   not "customer-tier pricing".
4. Use life-like examples with real-looking numbers, names and dates. A quote for R4 350 for
   Mrs Dlamini on 12 August beats "a quote for an amount".
5. Keep each scenario atomic. It should fail for exactly one business reason. If a scenario
   can fail for two different reasons, split it.
6. Keep the data in each scenario independent. One scenario must not depend on another
   having run first.
7. Make every criterion refutable. If nobody could ever look at an output and say "no, that
   one is wrong", it is not a criterion — it is a wish.
8. Use step-by-step screen actions only when the screen action is itself the thing being
   specified.

## The shape of one criterion

Each acceptance criterion has:

- **Intent**: the rule being specified, in one line.
- **Should go through**: scenarios that satisfy the rule.
- **Should be stopped**: scenarios the rule must stop.
- **Test data**: a table, required whenever the check varies by input, amount, date,
  status, threshold or category.

Both kinds are needed. A rule with only examples that go through has not been pinned down;
you cannot tell where it stops.

## Domain language, not mechanics

Write it the way the business talks:

```gherkin
Scenario: Trade customer gets the trade price
Given Bekker Joinery is a registered trade customer
When a quote is prepared for 12 metres of oak worktop
Then each metre is priced at the trade rate from the current price list
```

Not the way the work is done:

```gherkin
Scenario: Price lookup
Given the price list spreadsheet is open
When the trade column is read for row 47
Then the cell value is copied into the quote template
```

The second one describes a spreadsheet. Change the spreadsheet for a database and it is
wrong, even though the business rule never changed. The first one survives.

## Worked example — quotes from a price list

**Intent:** Every line on a quote is priced from the current price list, at the rate that
matches the customer's type.

### Should go through

```gherkin
Scenario: Retail customer is quoted the retail rate
Given the current price list prices oak worktop at R1 450 per metre retail
And Mrs Dlamini is a retail customer
When a quote is prepared for 3 metres of oak worktop
Then the quote shows 3 metres at R1 450 per metre
And the line total is R4 350
```

```gherkin
Scenario: Quote totals include VAT at the standard rate
Given a quote with a single line totalling R4 350 before VAT
When the quote is finished
Then the quote shows VAT of R652.50
And a total due of R5 002.50
```

### Should be stopped

```gherkin
Scenario: Discount is not applied to an item already on special
Given oak worktop is on special this month
And Bekker Joinery normally receives a 10% trade discount
When a quote is prepared for oak worktop
Then the 10% trade discount is not applied on top of the special
```

```gherkin
Scenario: An item missing from the price list is not guessed
Given walnut worktop does not appear on the current price list
When a quote is requested that includes walnut worktop
Then no price is put on that line
And the quote is held for the owner to price by hand
```

That last one is typical and worth copying. "It must never make up a price" is a rule the
owner will say out loud when asked what must never happen, and it turns straight into a scenario
that should be stopped.

### Test data

| Case | Input | Context | Expected outcome | Goes through or stopped |
|---|---|---|---|---|
| 1 | 3 m oak worktop | Retail customer, list price R1 450/m | Line total R4 350 | Goes through |
| 2 | 12 m oak worktop | Trade customer, trade price R1 160/m | Line total R13 920 | Goes through |
| 3 | 5 m oak worktop | Trade customer, item on special at R1 200/m | Priced at R1 200/m, no further discount | Stopped by the discount rule |
| 4 | 2 m walnut worktop | Not on the price list | Line left unpriced, quote held for the owner | Stopped |

## Worked example — monthly staff time report

**Intent:** The monthly report shows each person's hours per job for the calendar month, and
does not count hours twice.

### Should go through

```gherkin
Scenario: A month's hours are grouped by person and job
Given Thabo logged 6 hours on the Kruger kitchen and 2 hours on the Naidoo bathroom in July
When the July time report is prepared
Then Thabo shows 6 hours against the Kruger kitchen
And 2 hours against the Naidoo bathroom
And a July total of 8 hours
```

### Should be stopped

```gherkin
Scenario: A shift spanning month end is not counted in both months
Given a shift ran from 22:00 on 31 July to 02:00 on 1 August
When the July time report is prepared
Then only the hours worked before midnight on 31 July appear in July
```

```gherkin
Scenario: An entry with no job is not silently dropped
Given Thabo logged 3 hours in July with no job recorded against them
When the July time report is prepared
Then those 3 hours appear under "unassigned"
And the report is not sent until the owner has assigned them
```

### Test data

| Case | Input | Context | Expected outcome | Goes through or stopped |
|---|---|---|---|---|
| 1 | 8 h across two jobs | Both dated in July | July total 8 h, split 6/2 | Goes through |
| 2 | Shift 31 Jul 22:00 – 1 Aug 02:00 | Crosses month end | 2 h in July, 2 h in August | Goes through |
| 3 | Same shift | Crosses month end | 4 h in July and 4 h in August | Stopped |
| 4 | 3 h, no job recorded | July | Shown as unassigned, report held | Stopped from being sent |

## Worked example — annual financial statements from bank statements

**Intent:** Every transaction on the bank statements for the financial year appears exactly
once in the annual figures, under a category the owner recognises.

### Should go through

```gherkin
Scenario: The year's income matches the bank statements
Given the bank statements for March 2025 to February 2026 show R1 284 300 of deposits
And R46 000 of those deposits are the owner's own loan to the business
When the annual figures are prepared
Then income for the year is R1 238 300
And the R46 000 appears as a loan from the owner, not as income
```

### Should be stopped

```gherkin
Scenario: A transaction that cannot be categorised is not hidden
Given a R7 400 payment on 3 September has no matching invoice or description
When the annual figures are prepared
Then the payment appears in a "needs your decision" list
And it is not quietly filed under sundry expenses
```

```gherkin
Scenario: Transfers between the business's own accounts are not counted as income
Given R80 000 was moved from the business savings account to the current account
When the annual figures are prepared
Then that R80 000 does not appear as income
```

### Test data

| Case | Input | Context | Expected outcome | Goes through or stopped |
|---|---|---|---|---|
| 1 | R12 500 deposit, matches invoice 1042 | Customer payment | Counted as income | Goes through |
| 2 | R46 000 deposit from owner's personal account | Owner's loan | Counted as a loan, not income | Goes through |
| 3 | R80 000 transfer between own accounts | Internal transfer | Not counted as income | Stopped if counted as income |
| 4 | R7 400 payment, no description | Unmatched | Listed for the owner's decision | Stopped from being filed automatically |

## When to add a test data table

Add one whenever the answer changes with the input. In practice that is almost always, for
this kind of work:

- the price changes by customer type, quantity or month
- the treatment changes by amount, once it crosses an approval limit
- the answer changes by date — month end, year end, a rate that changed in March
- the answer changes by status — paid, unpaid, on special, discontinued
- the answer changes by category — income, expense, transfer, owner's loan

The table should make sense to the owner, their bookkeeper and whoever eventually builds the
thing, without any of them needing to read code.

## Where the examples come from

Both kinds of example come from the owner's own real pair: the one example that should sail
through their check, and the one that should be stopped. Use their example.
If they gave a real invoice number, a real customer, a real amount, keep them.

Invent an example only when they genuinely gave you none, and when you do, record it as an
assumption in the PRD so it gets checked later.
