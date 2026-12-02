import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generateBusinessResearchMission } from "../server/businessResearch";

const sourceUrls = Array.from({ length: 6 }, (_, index) => `https://example.org/source-${index + 1}`);
const payload = {
  businessOverview: "NSOS Technology provides school operations software and technology services.",
  productsServices: [{ name: "NSOS", status: "live", description: "School operations platform", sourceUrls: [sourceUrls[0]] }],
  customerSegments: Array.from({ length: 5 }, (_, index) => ({
    name: `Segment ${index + 1}`, painPoint: "Manual operations", proposedOffer: "Workflow automation", whyFit: "Operational fit",
  })),
  revenueOpportunities: Array.from({ length: 3 }, (_, index) => ({
    rank: index + 1, offer: `Offer ${index + 1}`, target: "SMEs", pricingEstimate: "Estimate only",
    timeToFirstPayment: "1-2 weeks", rationale: "Low setup", firstAction: "Contact decision maker",
  })),
  sevenDayPlan: Array.from({ length: 7 }, (_, index) => ({
    day: index + 1, actions: ["Research and qualify"], successMetric: "One qualified lead",
  })),
  prospects: Array.from({ length: 5 }, (_, index) => ({
    company: `Verified Organisation ${index + 1}`,
    website: sourceUrls[index],
    segment: "SME",
    fitReason: "Publicly documented operational need",
    verifiedEvidence: "Official organisation page",
    sourceUrl: sourceUrls[index],
    publicContactRoute: "Not found",
    personalizedSubject: "A practical operations improvement",
    personalizedMessage: "I noticed your organisation's work and would like to discuss a relevant operations improvement.",
  })),
  autonomousActivities: ["Public-source research"],
  approvalRequiredActivities: ["Sending outreach", "Spending money"],
  risksAndUnknowns: ["Commercial fit needs direct confirmation"],
  sources: sourceUrls.map((url, index) => ({ title: `Source ${index + 1}`, url })),
};

function fakeAI(data: any, urls = sourceUrls) {
  return {
    models: {
      generateContent: async () => ({
        text: JSON.stringify(data),
        candidates: [{
          groundingMetadata: {
            groundingChunks: urls.map((uri, index) => ({ web: { title: `Grounded source ${index + 1}`, uri } })),
          },
        }],
      }),
    },
  };
}

describe("grounded business research", () => {
  it("creates research, five source-linked prospects, outreach drafts and a CSV tracker", async () => {
    const mission = await generateBusinessResearchMission(fakeAI(payload), "Research NSOS Technology revenue opportunities");
    assert.equal(mission.researchVerified, true);
    assert.equal(mission.spreadsheet.totalCount, 5);
    assert.equal(mission.campaign.emails.length, 5);
    assert.equal(mission.campaign.emails[0].status, "draft");
    assert.match(mission.files.find((file: any) => file.name.endsWith(".csv")).content, /Verified Organisation 1/);
    assert.match(mission.document.markdownContent, /Grounding sources/);
    assert.ok(mission.researchSources.length >= 5);
  });

  it("rejects prospect claims without a matching grounding URL", async () => {
    const ungrounded = {
      ...payload,
      prospects: payload.prospects.map((prospect, index) => ({
        ...prospect,
        sourceUrl: index === 4 ? "https://invented.example.invalid/" : prospect.sourceUrl,
      })),
    };
    await assert.rejects(
      () => generateBusinessResearchMission(fakeAI(ungrounded), "Research NSOS Technology"),
      /verified 4 of the required 5 prospects/,
    );
  });

  it("rejects research with too few grounding sources", async () => {
    await assert.rejects(
      () => generateBusinessResearchMission(fakeAI(payload, sourceUrls.slice(0, 2)), "Research NSOS Technology"),
      /did not return enough grounded source links/,
    );
  });
});
