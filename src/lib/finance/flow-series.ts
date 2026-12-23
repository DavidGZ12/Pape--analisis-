import {z} from "zod";
export const flowSeriesSchema=z.object({
  methods:z.array(z.object({method:z.string(),inflow:z.string(),outflow:z.string(),net:z.string()})),
  series:z.array(z.object({bucket:z.string(),inflow:z.string(),outflow:z.string(),net:z.string(),capital_in:z.string(),capital_out:z.string()})),
  cash_checks:z.object({deviations:z.number().int(),absolute_gap:z.string()}),
});
