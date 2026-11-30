import React from "react";

const money = (value) => `$${Number(value || 0).toFixed(2)}`;
export function ProviderBudgets({ budget }) {
  if (!budget.providers) return null;
  return (
    <section className="panel">
      <h2>Separate provider test allowances</h2>
      <table>
        <thead>
          <tr>
            <th>Provider</th>
            <th>Allowance</th>
            <th>Reserved</th>
            <th>Remaining</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(budget.providers).map(([provider, allowance]) => (
            <tr key={provider}>
              <td>{provider === "anthropic" ? "Anthropic" : "fal.ai"}</td>
              <td>{money(allowance.limit)}</td>
              <td>{money(allowance.reserved)}</td>
              <td>
                {money(Math.max(0, allowance.limit - allowance.reserved))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Each provider has its own hard limit across all studios and QA. Unused
        allowance cannot transfer between providers.
      </p>
      <p>
        Fresh test window started {new Date(budget.resetAt).toLocaleString()}.
        Earlier reservations of {money(budget.historicalReserved)} remain in
        history and do not count against these new allowances.
      </p>
    </section>
  );
}
