package io.github.cskwork.finlab.transaction.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;

class CashLedgerTest {
    @Test
    void addsDepositsAndSalesAndTakesOffBuysWithdrawalsAndEveryFee() {
        assertThat(CashLedger.balance(List.of(
                entry(TransactionType.DEPOSIT, "5000", "1", "0"),
                entry(TransactionType.BUY, "10", "400", "1.25"),
                entry(TransactionType.SELL, "4", "420", "1"),
                entry(TransactionType.WITHDRAW, "100", "1", "2")))).isEqualByComparingTo("2575.75");
    }

    @Test
    void anEmptyLedgerHoldsNothing() {
        assertThat(CashLedger.balance(List.of())).isZero();
    }

    @Test
    void reportsNoBalanceWhenItCannotBeKnown() {
        assertThat(CashLedger.balance(List.of(entry(TransactionType.BUY, "10", "400", "1")))).isNull();
        assertThat(CashLedger.balance(List.of(
                entry(TransactionType.DEPOSIT, "5000", "1", "0"),
                entry(TransactionType.DEPOSIT, null, null, "0")))).isNull();
    }

    private static LedgerEntry entry(TransactionType type, String qty, String price, String fee) {
        return new LedgerEntry(type, "AAPL", decimal(qty), decimal(price), new BigDecimal(fee), Instant.EPOCH);
    }

    private static BigDecimal decimal(String value) {
        return value == null ? null : new BigDecimal(value);
    }
}
