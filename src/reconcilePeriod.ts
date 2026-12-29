import {movementMatches} from "./batchMovement";
import type {Scope} from "./access";
import type {State} from "./domain";
import {ledger} from "./ledger";
import {millReport} from "./millMetrics";

// A balanced journal alone cannot detect disagreement with the production report.
export function reconcilePeriod(scope:Scope,state:State,end:string){
 const from=end.slice(0,7)+"-01";
 const book=ledger(scope,state.events,from,end);
 const mill=millReport(state,from,end);
 if(!book.reconciled||!movementMatches(mill.batchFlow,book)||book.trial.wheat.debit!==mill.purchases||book.assets!==book.liabilities+book.closingEquity||
    book.capital+book.earnings!==book.closingEquity||
    book.trial.revenue.credit!==mill.revenue||
    book.trial.cost.debit!==mill.productCost.flour+mill.productCost.bran||
    book.gain!==mill.gain||book.result!==mill.estimated||book.interestPaid!==mill.interestPaid||
    book.trial.depreciation.debit!==mill.depreciation||
    book.flow.incoming!==mill.cash.sales||book.flow.outgoing!==mill.cash.costs||
    book.netCash!==mill.cash.net)throw Error("closeMismatch");
 return book;
}
