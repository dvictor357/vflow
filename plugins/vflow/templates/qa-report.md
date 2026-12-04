# QA report

Revision tested: <commit or diff identifier after the last edit>

| Gate | Command | Result and actual output tail |
|---|---|---|
| Build | `<command>` | <output, or not applicable and why> |
| Lint / typecheck | `<command>` | <output, or not applicable and why> |
| Tests (offline) | `<command>` | <output, including the new test result> |
| Real-behavior check | `<command or action>` | <observed output or state> |

Tested: <behaviors and boundaries exercised>
Not tested: <checks not run and why>
New tests: <names, and the actual failing result without the change>
Fix loops used: <0 to 3>
Attempt ledger: <attempt, evidence, next method; change methods on loop 2, require new evidence on loop 3>
