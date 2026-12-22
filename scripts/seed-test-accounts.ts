// Creates the local accounts for checking the app by hand. Test commands never
// touch them. Existing accounts are kept; --reset recreates them and deletes
// everything they own. Refuses any database that is not on this machine.
//
//   pnpm db:seed-test-accounts [--reset]
import { MANUAL_ACCOUNTS, TEST_PASSWORD, seedManualAccounts } from "../e2e/test-accounts.ts";

seedManualAccounts({ reset: process.argv.includes("--reset") })
  .then((created) => {
    console.log(`Manual accounts (password for all: ${TEST_PASSWORD}):`);
    for (const { login, tier, admin } of MANUAL_ACCOUNTS) {
      const status = created.includes(login) ? "created" : "kept as it was";
      console.log(`  ${tier.padEnd(4)}  ${login.padEnd(12)}  ${status}${admin ? ", opens /admin/ai" : ""}`);
    }
    if (created.length) console.log("New accounts have 28 sample words in 3 decks, in every card state.");
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
