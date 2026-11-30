import { describe, expect, it } from "vitest";
import { parseAtsUrl } from "./ats";

describe("parseAtsUrl", () => {
  it.each([
    ["https://boards.greenhouse.io/airbnb/jobs/8365363", { source: "greenhouse", board: "airbnb", id: "8365363" }],
    ["https://job-boards.greenhouse.io/airbnb/jobs/8365363?gh_src=x", { source: "greenhouse", board: "airbnb", id: "8365363" }],
    ["https://boards.greenhouse.io/embed/job_app?for=airbnb&token=8365363", { source: "greenhouse", board: "airbnb", id: "8365363" }],
    ["https://jobs.lever.co/palantir/6ed76ce8-4156-4b60-b120-403538bd66cd/apply", { source: "lever", board: "palantir", id: "6ed76ce8-4156-4b60-b120-403538bd66cd" }],
    ["https://jobs.ashbyhq.com/ramp/34413f8d-26bf-4bbc-8ade-eb309a0e2245", { source: "ashby", board: "ramp", id: "34413f8d-26bf-4bbc-8ade-eb309a0e2245" }],
  ])("parses %s", (url, expected) => {
    expect(parseAtsUrl(url)).toEqual(expected);
  });

  it.each(["https://www.linkedin.com/jobs/view/123", "not a url", "https://boards.greenhouse.io/airbnb"])("rejects %s", (url) => {
    expect(parseAtsUrl(url)).toBeNull();
  });
});
