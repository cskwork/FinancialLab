package io.github.cskwork.finlab.transaction.domain;

import java.math.BigDecimal;
import java.util.List;

/** The cash a ledger leaves, by the same rules as the frontend's cashLedger.ts. */
public final class CashLedger {
    private CashLedger() {
    }

    /**
     * Zero for an empty ledger. Null when the balance cannot be known: no deposit or withdrawal was recorded with
     * an amount, or one was recorded without it.
     */
    public static BigDecimal balance(List<LedgerEntry> entries) {
        var balance = BigDecimal.ZERO;
        var tracksCash = entries.isEmpty();
        for (var entry : entries) {
            if (entry.qty() == null && entry.price() == null) {
                return null;
            }
            var gross = orOne(entry.qty()).multiply(orOne(entry.price()));
            balance = switch (entry.type()) {
                case BUY, WITHDRAW -> balance.subtract(gross).subtract(entry.fee());
                case SELL, DEPOSIT -> balance.add(gross).subtract(entry.fee());
            };
            tracksCash |= entry.type() == TransactionType.DEPOSIT || entry.type() == TransactionType.WITHDRAW;
        }
        return tracksCash ? balance : null;
    }

    private static BigDecimal orOne(BigDecimal value) {
        return value == null ? BigDecimal.ONE : value;
    }
}
