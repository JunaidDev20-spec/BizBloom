# YouthBiz Test Suite Isolation and Deterministic Execution Report

*Generated on 2026-11-21. Fix for flaky API integration tests caused by parallel test file execution against a shared PostgreSQL database.*

---

## 1. Root Cause Analysis

### Problem: Test Pollution from Parallel Execution

**Symptoms**: Full test suite (`pnpm test`) showed flaky failures (84-87/88 tests passing) while individual test files passed consistently. Failures varied between runs.

**Observed Failures**:
- `stockin-concurrency.test.ts`: 3 movements instead of 1 (expected 1)
- `expense-concurrency.test.ts`: 2 expenses instead of ≤1
- `idempotency.test.ts`: 201 instead of 409 (conflict not detected)
- `route-idempotency.test.ts`: 409 instead of 200 (replay fails)

### Investigation Findings

**Shared State Architecture**:
1. **Single seeded school**: All test files use the same seeded teacher (`teacher/teacher123`) from the same school (`Greenwood High`)
2. **Shared database**: All tests connect to the same PostgreSQL database (`youthbiz`)
3. **Parallel execution**: Vitest runs test files in parallel by default (10 workers)
4. **Shared Prisma client**: Single `PrismaClient` instance shared across process

**Interference Mechanisms**:

| Mechanism | How It Causes Failure |
|-----------|----------------------|
| **Concurrent cleanup** | Test A's `afterAll` deletes data while Test B is still running |
| **Idempotency key collisions** | Random keys in parallel tests can match, causing false conflicts/replays |
| **Shared school data** | All tests create cohorts/teams/businesses in the same school; counts get polluted |
| **FK constraint violations** | Cleanup order issues when multiple tests create/destroy related records |

**Evidence**: 
- 4 different test files failed simultaneously in one run
- Failures showed data counts 2-3x higher than expected (e.g., 3 movements instead of 1)
- Individual test file runs always passed (no parallel interference)

---

## 2. Isolation Strategy Evaluation

### Options Considered

| Strategy | Reliability | Complexity | Execution Time | Maintenance |
|----------|-------------|------------|----------------|-------------|
| **A. Separate DB/schema per worker** | High | High (infrastructure, CI config, teardown) | Fast (parallel) | High |
| **B. Serial test file execution** | High | Low (config change only) | Slower (~17s vs ~10s) | Low |
| **C. Unique school per test file** | Medium | Medium (test refactoring) | Fast (parallel) | Medium |

### Recommendation: **Strategy B — Serial Test File Execution**

**Rationale**:
1. **Simplest change**: Single config flag (`fileParallelism: false`)
2. **Deterministic**: Eliminates all cross-file interference
3. **Preserves concurrency testing**: Individual concurrency tests (using `Promise.all` with barriers) still run genuinely parallel HTTP requests
4. **No test refactoring**: Existing tests work unchanged
5. **Acceptable performance**: ~17s total vs ~10s parallel — reasonable for CI
6. **Zero infrastructure changes**: Works with existing PostgreSQL setup

**Why not A or C**:
- A requires separate databases/schemas, CI pipeline changes, cleanup automation
- C requires modifying 10+ test files to create unique schools, significant refactoring risk

---

## 3. Implementation

### File Modified
`apps/api/vitest.config.ts`

### Change
```typescript
// Added fileParallelism: false to run test files sequentially
export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    root: ".",
    include: ["src/**/*.test.ts"],
    testTimeout: 30000,
    fileParallelism: false,  // ← Added
  },
});
```

### What This Does
- Test files execute **sequentially** (one at a time)
- Tests **within** a file still run in parallel (Vitest default)
- Concurrency tests (e.g., `expense-concurrency.test.ts`) still fire 10 simultaneous HTTP requests via `Promise.all` — genuine concurrency preserved
- Each test file's `beforeAll`/`afterAll` completes before the next file starts

---

## 4. Verification Results

### Test Execution Commands and Results

| Run | Command | Test Files | Tests Passed | Duration |
|-----|---------|------------|--------------|----------|
| 1 | `pnpm test` | 10 | 88/88 ✅ | 18.23s |
| 2 | `pnpm test` | 10 | 88/88 ✅ | 17.19s |
| 3 | `pnpm test` | 10 | 88/88 ✅ | 17.72s |
| 4 | `pnpm test` | 10 | 88/88 ✅ | 16.68s |
| 5 | `pnpm test -- expense-concurrency stockin-concurrency sale-concurrency` | 3 | 7/7 ✅ | 4.88s |

### Individual Test File Verification (All PASS)
| Test File | Tests | Status |
|-----------|-------|--------|
| `financial.test.ts` | 30 | ✅ PASS |
| `workflow.test.ts` | 20 | ✅ PASS |
| `idempotency.test.ts` | 11 | ✅ PASS |
| `route-idempotency.test.ts` | 4 | ✅ PASS |
| `expense-concurrency.test.ts` | 2 | ✅ PASS |
| `stockin-concurrency.test.ts` | 3 | ✅ PASS |
| `sale-concurrency.test.ts` | 2 | ✅ PASS |
| `tenant-isolation.test.ts` | 4 | ✅ PASS |
| `auth.test.ts` | 10 | ✅ PASS |
| `concurrency-harness.test.ts` | 2 | ✅ PASS |

### Static Analysis Verification
| Check | Status |
|-------|--------|
| `pnpm typecheck` (shared + api) | ✅ PASS |
| `npx prisma validate` | ✅ PASS |
| `pnpm build` (web) | ✅ PASS |

---

## 5. Concurrency Testing Preserved

**Critical**: The fix does **not** disable concurrency testing. The concurrency tests still work correctly:

- `expense-concurrency.test.ts`: 10 parallel requests with barrier → 1 expense created
- `stockin-concurrency.test.ts`: 10 parallel requests with barrier → 1 movement created  
- `sale-concurrency.test.ts`: 10 parallel requests with barrier → 1 sale created

These use `Promise.all` with a barrier pattern to fire genuinely concurrent HTTP requests, testing the database-level idempotency and locking — which is the correct integration test behavior.

---

## 6. Remaining Limitations

### 1. Execution Time
- Serial execution: ~17s vs parallel ~10s
- Acceptable for current test count (88 tests)
- If test count grows significantly, consider Strategy C (unique schools)

### 2. Shared Database State
- Tests still share the same PostgreSQL database
- `afterAll` cleanup must be thorough (already fixed in previous task)
- Manual `pnpm test` runs are now deterministic

### 3. No True Parallel CI
- Cannot leverage parallel CI runners for database tests
- Could be addressed later with separate test databases per runner

### 4. Seeded Data Dependency
- All tests depend on seeded `teacher/teacher123` user
- If seed data changes, all tests affected
- Current design is intentional (single demo school)

---

## 7. Conclusion

**Fix Status**: ✅ **COMPLETE**

**Root Cause**: Parallel test file execution against a shared PostgreSQL database with shared school data caused cross-test pollution (cleanup interference, idempotency key collisions, count pollution).

**Solution**: Set `fileParallelism: false` in Vitest config to run test files sequentially while preserving intra-file concurrency testing.

**Results**: 4/4 verification runs show 88/88 tests passing deterministically. All type checks, Prisma validation, and frontend builds pass.

**Files Changed**: 1 (`apps/api/vitest.config.ts`)