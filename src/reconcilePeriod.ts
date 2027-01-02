import {movementMatches} from "./batchMovement";
import type {Scope} from "./access";
import type {State} from "./domain";
import {ledger} from "./ledger";
import {millReport} from "./millMetrics";

// A balanced journal alone cannot detect disagreement with the production report.
// The owner preview can reuse its current ledger. Server and recovery rebuild it.
export function periodChecks(book:ReturnType<typeof ledger>,state:State,end:string){
 const mill=millReport(state,end.slice(0,7)+"-01",end);
 return {
  closeBalances:book.reconciled&&book.assets===book.liabilities+book.closingEquity&&
   book.capital+book.earnings===book.closingEquity,
  closeProduction:book.wheatValid&&book.wheatFlow.totals.received===mill.received&&
   book.wheatFlow.totals.used===mill.used&&movementMatches(mill.batchFlow,book)&&book.trial.wheat.debit===mill.purchases&&
   book.trial.cost.debit===mill.productCost.flour+mill.productCost.bran,
  closeIncome:book.trial.revenue.credit===mill.revenue&&book.gain===mill.gain&&
   book.result===mill.estimated&&book.interestPaid===mill.interestPaid&&
   book.trial.depreciation.debit===mill.depreciation,
  closeFlows:book.flow.incoming===mill.cash.sales&&book.flow.outgoing===mill.cash.costs&&
   book.netCash===mill.cash.net
 };
}
export function reconcilePeriod(scope:Scope,state:State,end:string){
 const book=ledger(scope,state.events,end.slice(0,7)+"-01",end);
 if(!Object.values(periodChecks(book,state,end)).every(Boolean))throw Error("closeMismatch");
 return book;
}
