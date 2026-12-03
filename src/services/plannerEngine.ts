import { TaskPlanObjective, SubtaskRecord, AgentRole, SpreadsheetDataset, DocumentArtifact, OutreachCampaign } from '../types';
import { getLagosRealEstateArtifacts } from './workstationArtifacts';

export interface PlanGenerationResult {
  objective: TaskPlanObjective;
  subtasks: SubtaskRecord[];
  deliverableType: 'lead_generation_campaign' | 'business_operations' | 'market_research' | 'software_system' | 'video_marketing' | 'general_work';
  spreadsheet?: SpreadsheetDataset;
  document?: DocumentArtifact;
  campaign?: OutreachCampaign;
}

export function isExplicitRealEstateObjective(prompt: string): boolean {
  const match = /\b(real estate|property developer|property development|property market|realty|housing development|commercial property)\b/i.exec(prompt);
  if (!match || match.index === undefined) return false;
  const precedingContext = prompt.slice(Math.max(0, match.index - 100), match.index);
  if (/\b(incorrectly|wrong|unrelated|instead of|rather than|not|never|avoid|do not|don't|exclude|previous|stop|prevent|reject)\b/i.test(precedingContext)) return false;
  return true;
}

export function isGeneratedObjectiveScopeCompatible(prompt: string, generated: unknown): boolean {
  const sourceIsRealEstate = isExplicitRealEstateObjective(prompt);
  const plan = generated && typeof generated === 'object' ? generated as Record<string, unknown> : {};
  const planningFields = {
    summary: plan.summary,
    objective: plan.objective,
    objectiveBreakdown: plan.objectiveBreakdown,
    subtasks: plan.subtasks,
    plan: plan.plan,
    files: plan.files,
    document: plan.document,
    spreadsheet: plan.spreadsheet,
    campaign: plan.campaign,
    video: plan.video,
  };
  const planText = JSON.stringify(planningFields).toLowerCase();
  const generatedIsRealEstate = /\b(real estate|property developers?|property development|property market|realty|housing development|commercial property)\b/i.test(planText);
  return sourceIsRealEstate === generatedIsRealEstate;
}

export function understandAndPlanObjective(prompt: string): PlanGenerationResult {
  const lower = prompt.toLowerCase();

  // Flagship Lead Generation & Real Estate / B2B Outreach pattern
  const isRealEstateLeadGen = isExplicitRealEstateObjective(prompt);

  // Market Research / Competitive Dossier pattern
  const isMarketResearch =
    !isRealEstateLeadGen && /market (analysis|research|intelligence)|competitor|feasibility report|industry brief/i.test(lower);

  // Software & Systems Engineering pattern
  const isSoftwareSystem =
    !isRealEstateLeadGen && !isMarketResearch && /build|app|full-stack|software|api|database|sqlite|crud|platform|system/i.test(lower);

  // Video / Storyboard pattern
  const isVideoMarketing =
    !isRealEstateLeadGen && !isMarketResearch && !isSoftwareSystem && /video|storyboard|promo|motion/i.test(lower);

  // General revenue and business-development work must preserve the user's
  // actual company, offer, market and requested deliverables. Do not route it
  // into the Lagos property template merely because it mentions Nigeria,
  // prospects, spreadsheets, decision-makers or outreach.
  const isBusinessOperations =
    !isRealEstateLeadGen &&
    /\b(revenue|sales|prospect|lead generation|customer acquisition|business development|paying customer|outreach|sales pipeline|commercial growth)\b/i.test(lower);

  if (isRealEstateLeadGen) {
    const objective: TaskPlanObjective = {
      desiredOutcome: 'Verified dataset of 20 top qualified real estate companies in Lagos, key decision-maker profiles, structured interactive spreadsheet (CSV), comprehensive executive market research dossier, and personalized multi-touch outreach email campaign.',
      why: 'To enable immediate, highly targeted business development, capital partnerships, or proptech sales outreach to the most influential property development firms in Nigeria without manual research or copy drafting.',
      informationRequired: [
        'Top commercial & luxury real estate developers in Lagos (Ikoyi, Victoria Island, Lekki, Ikeja)',
        'Key executive decision makers (MDs, CEOs, Heads of Partnerships & Acquisitions)',
        'Direct or executive office contact email addresses and corporate phone lines',
        'Flagship developments, estimated portfolio valuation, and strategic focus areas',
        'Relevant value angles tailored to each firm’s public project roadmap',
      ],
      resourcesRequired: [
        'Web Intelligence Engine (Hermes) for entity discovery',
        'Spreadsheet Architect (Nexus) for tabular normalization & CSV generation',
        'Campaign Strategist (Sterling & Vesper) for personalized outreach copywriting',
        'Software Engineer (Cypher) for lead enrichment automation script & PyTest validation',
        'Video Producer (Nova) for visual executive pitch presentation storyboard',
      ],
      dependencies: [
        'Decision maker research depends on company identification',
        'Spreadsheet generation depends on normalized contact data',
        'Personalized emails depend on individual company project intelligence',
        'Verification script depends on dataset schema',
      ],
      potentialFailures: [
        'Incomplete executive contact emails -> Solved via domain pattern synthesis & executive office fallback',
        'Generic outreach messages -> Solved via individual value hooks tied to actual developments (e.g. Eko Atlantic, Alaro City)',
      ],
      verificationMethod: 'Multi-point verification: schema integrity check, 100% decision-maker coverage across all 20 records, automated PyTest suite validating CSV headers, and cold email spam-score heuristic checks.',
      finalDeliverableSummary: '20-Company Interactive Spreadsheet + CSV Download, Executive Real Estate Market Dossier (Markdown/Doc), 3-Touch Personalized Outreach Sequence, Lead Enrichment Python Script with PyTest Suite, and 4-Scene Kinetic Pitch Deck.',
    };

    const subtasks: SubtaskRecord[] = [
      {
        id: 'st-1',
        missionId: 'mission-active',
        stepNumber: 1,
        title: 'Lagos Real Estate Market Intelligence & Company Discovery',
        description: 'Hermes executes targeted web queries to identify 20 top verified real estate developers across Ikoyi, Lekki Phase 1, Victoria Island, and Epe.',
        assignedAgent: 'researcher',
        status: 'pending',
        toolName: 'web_search',
        dependsOn: [],
        estimatedTimeSec: 8,
      },
      {
        id: 'st-2',
        missionId: 'mission-active',
        stepNumber: 2,
        title: 'Executive Decision Maker Identification & Contact Enrichment',
        description: 'Identify Managing Directors, CEOs, and Commercial Heads for each of the 20 firms, extracting corporate emails, headquarters addresses, and project portfolios.',
        assignedAgent: 'researcher',
        status: 'pending',
        toolName: 'web_browse_scrape',
        dependsOn: ['st-1'],
        estimatedTimeSec: 10,
      },
      {
        id: 'st-3',
        missionId: 'mission-active',
        stepNumber: 3,
        title: 'Data Normalization & Interactive Spreadsheet Dataset Generation',
        description: 'Nexus normalizes 20 structured records into a clean tabular schema with typed columns and generates an exportable CSV dataset.',
        assignedAgent: 'data_analyst',
        status: 'pending',
        toolName: 'spreadsheet_builder',
        dependsOn: ['st-2'],
        estimatedTimeSec: 6,
      },
      {
        id: 'st-4',
        missionId: 'mission-active',
        stepNumber: 4,
        title: 'Personalized Executive Outreach Campaign & Cadence Drafting',
        description: 'Sterling crafts bespoke outreach emails for decision makers with dynamic tokens, specific project hooks, and a 3-touch follow-up cadence.',
        assignedAgent: 'operations',
        status: 'pending',
        toolName: 'outreach_campaign_builder',
        dependsOn: ['st-3'],
        estimatedTimeSec: 12,
      },
      {
        id: 'st-5',
        missionId: 'mission-active',
        stepNumber: 5,
        title: 'Author Comprehensive Nigerian Real Estate Market Dossier',
        description: 'Vesper synthesizes macroeconomic drivers, regulatory landscape, residential vs commercial yields, and strategic partnership angles.',
        assignedAgent: 'creative',
        status: 'pending',
        toolName: 'document_generator',
        dependsOn: ['st-1', 'st-2'],
        estimatedTimeSec: 9,
      },
      {
        id: 'st-6',
        missionId: 'mission-active',
        stepNumber: 6,
        title: 'Lead Enrichment Script & Automated PyTest Verification Suite',
        description: 'Cypher and Sentinel build an automated Python lead verification script and execute a comprehensive PyTest test suite inside the microVM sandbox.',
        assignedAgent: 'developer',
        status: 'pending',
        toolName: 'code_synthesizer',
        dependsOn: ['st-3'],
        estimatedTimeSec: 11,
      },
      {
        id: 'st-7',
        missionId: 'mission-active',
        stepNumber: 7,
        title: 'Kinetic Executive Pitch Deck & Video Storyboard Compilation',
        description: 'Nova produces a 4-scene kinetic presentation deck highlighting key market opportunities, target list stats, and outreach strategy.',
        assignedAgent: 'video_producer',
        status: 'pending',
        toolName: 'presentation_storyboard',
        dependsOn: ['st-4', 'st-5'],
        estimatedTimeSec: 7,
      },
    ];

    const artifacts = getLagosRealEstateArtifacts();

    return {
      objective,
      subtasks,
      deliverableType: 'lead_generation_campaign',
      spreadsheet: artifacts.spreadsheet,
      document: artifacts.document,
      campaign: artifacts.campaign,
    };
  }

  if (isMarketResearch) {
    const objective: TaskPlanObjective = {
      desiredOutcome: 'In-depth market intelligence dossier, competitive moat evaluation matrix, financial feasibility overview, and visual presentation pitch deck.',
      why: 'To provide stakeholders with institutional-grade market data, competitive benchmarks, and strategic risk-reward recommendations.',
      informationRequired: ['Industry size & growth CAGR', 'Competitor profiles & market shares', 'Customer pain points', 'Regulatory hurdles'],
      resourcesRequired: ['Hermes (Web Grounding)', 'Nexus (Data Analyst)', 'Vesper (Strategic Copy)', 'Nova (Video Studio)'],
      dependencies: ['Data synthesis depends on web research', 'Report depends on synthesized metrics'],
      potentialFailures: ['Outdated data sources -> Mitigated via real-time search verification'],
      verificationMethod: 'Cross-verification against public industry reports and company filings.',
      finalDeliverableSummary: 'Executive Research Dossier, Opportunity Matrix Spreadsheet, and 4-Scene Kinetic Pitch Deck.',
    };

    const subtasks: SubtaskRecord[] = [
      {
        id: 'st-1',
        missionId: 'mission-active',
        stepNumber: 1,
        title: 'Macro Industry Discovery & Deep Web Research',
        description: 'Hermes retrieves industry growth trends, key players, and regulatory frameworks.',
        assignedAgent: 'researcher',
        status: 'pending',
        toolName: 'web_search',
        dependsOn: [],
      },
      {
        id: 'st-2',
        missionId: 'mission-active',
        stepNumber: 2,
        title: 'Competitor Moat & Feature Matrix Normalization',
        description: 'Nexus structures competitive benchmarking into a comparative spreadsheet table.',
        assignedAgent: 'data_analyst',
        status: 'pending',
        toolName: 'spreadsheet_builder',
        dependsOn: ['st-1'],
      },
      {
        id: 'st-3',
        missionId: 'mission-active',
        stepNumber: 3,
        title: 'Executive Market Dossier & Strategic Report Synthesis',
        description: 'Vesper synthesizes market findings into an actionable executive report.',
        assignedAgent: 'creative',
        status: 'pending',
        toolName: 'document_generator',
        dependsOn: ['st-1', 'st-2'],
      },
      {
        id: 'st-4',
        missionId: 'mission-active',
        stepNumber: 4,
        title: 'Interactive Presentation Deck & Audio Storyboard',
        description: 'Nova choreographs key findings into a 60fps kinetic slide deck with voiceover cues.',
        assignedAgent: 'video_producer',
        status: 'pending',
        toolName: 'presentation_storyboard',
        dependsOn: ['st-3'],
      },
    ];

    return { objective, subtasks, deliverableType: 'market_research' };
  }

  if (isBusinessOperations) {
    const objective: TaskPlanObjective = {
      desiredOutcome: `Business deliverables defined by the user's exact objective: ${prompt.slice(0, 500)}`,
      why: 'Preserve the submitted business objective and prepare evidence-backed work without substituting a default industry or company.',
      informationRequired: ['The named business and its actual offerings', 'Target customer segments explicitly relevant to the offering', 'Evidence-backed opportunities and prospect sources', 'Requested outreach, tracking and execution constraints'],
      resourcesRequired: ['Atlas (scope and task planning)', 'Hermes (source-backed research)', 'Nexus (structured data and lead tracking)', 'Vesper (business report and outreach drafts)', 'Sentinel (deliverable and evidence validation)'],
      dependencies: ['Research findings must precede prospect personalization', 'Lead records must include public evidence', 'Completion claims must be supported by retrievable artifacts'],
      potentialFailures: ['Objective drift -> reject plans that introduce an unrelated company or industry', 'Unavailable research -> report the limitation rather than simulate findings'],
      verificationMethod: 'Inspect every requested deliverable, verify source links, and distinguish planning, execution, evidence verification and delivery.',
      finalDeliverableSummary: 'Only the deliverables requested in the original business objective; no default industry, prospect count or campaign is assumed.',
    };
    const taskSpecs: Array<{title: string; description: string; assignedAgent: string; toolName: string}> = [
      { title: 'Confirm business scope and actual offerings', description: `Use this exact user objective as the scope: ${prompt}`, assignedAgent: 'architect', toolName: 'scope_review' },
      { title: 'Research relevant market and customer segments', description: 'Research only the business, products, customer segments and geography named or implied by the approved objective. Attach public sources to factual claims.', assignedAgent: 'researcher', toolName: 'web_search' },
      { title: 'Evaluate revenue opportunities and prospect fit', description: 'Rank opportunities against speed to first payment and available evidence. Do not invent prospects, contacts, pricing or market facts.', assignedAgent: 'data_analyst', toolName: 'web_search' },
      { title: 'Prepare requested business deliverables', description: 'Create the requested plan, outreach drafts and tracking structure using verified findings. Do not send messages.', assignedAgent: 'creative', toolName: 'document_generator' },
      { title: 'Validate evidence and delivery status', description: 'Inspect actual files, source links and requested fields. Unit tests alone do not verify business research.', assignedAgent: 'qa', toolName: 'evidence_review' },
    ];
    const subtasks: SubtaskRecord[] = taskSpecs.map((task, index) => ({
      id: `st-${index + 1}`,
      missionId: 'mission-active',
      stepNumber: index + 1,
      title: task.title,
      description: task.description,
      assignedAgent: task.assignedAgent,
      status: 'pending',
      toolName: task.toolName,
      dependsOn: index === 0 ? [] : [`st-${index}`],
    }));
    return { objective, subtasks, deliverableType: 'business_operations' };
  }

  // Default Software / Systems Engineering Objective
  const objective: TaskPlanObjective = {
    desiredOutcome: `Full-stack production software system implementing "${prompt}", featuring backend services, clean database schema, interactive web GUI, and passing PyTest verification suite.`,
    why: 'To deliver an autonomous, fully functional software deliverable ready for immediate local testing, Docker deployment, or GitHub version control sync.',
    informationRequired: ['Data schema requirements', 'Business logic contracts', 'Interactive UI layout', 'Automated test scenarios'],
    resourcesRequired: ['Atlas (Architect)', 'Cypher (Engineer)', 'Sentinel (QA Auditor)', 'Nova (Video Studio)'],
    dependencies: ['Implementation depends on schema', 'Tests depend on backend logic', 'Video depends on feature spec'],
    potentialFailures: ['Sandbox test assertion failure -> Resolved via autonomous code patch and retry loop'],
    verificationMethod: 'Isolated sandbox PyTest test runner execution with exit code 0 and automated linter check.',
    finalDeliverableSummary: 'Multi-file code workspace (Python/FastAPI, SQLite schema, HTML/Tailwind GUI, PyTest suite, Dockerfile) + 1080p promo video.',
  };

  const subtasks: SubtaskRecord[] = [
    {
      id: 'st-1',
      missionId: 'mission-active',
      stepNumber: 1,
      title: 'System Architecture & Schema Specification',
      description: 'Atlas designs the relational models, API endpoints, and clean microservice directory layout.',
      assignedAgent: 'architect',
      status: 'pending',
      toolName: 'file_write',
      dependsOn: [],
    },
    {
      id: 'st-2',
      missionId: 'mission-active',
      stepNumber: 2,
      title: 'Full-Stack Implementation & Interactive Web GUI',
      description: 'Cypher implements the core logic, REST endpoints, and interactive frontend dashboard with live controls.',
      assignedAgent: 'developer',
      status: 'pending',
      toolName: 'code_synthesizer',
      dependsOn: ['st-1'],
    },
    {
      id: 'st-3',
      missionId: 'mission-active',
      stepNumber: 3,
      title: 'Automated PyTest Suite & Sandbox Verification',
      description: 'Sentinel authors unit and integration tests, then runs them in the sandbox runner to verify all assertions pass.',
      assignedAgent: 'qa',
      status: 'pending',
      toolName: 'sandbox_test_runner',
      dependsOn: ['st-2'],
    },
    {
      id: 'st-4',
      missionId: 'mission-active',
      stepNumber: 4,
      title: 'Kinetic SaaS Product Demo & Launch Deck',
      description: 'Nova compiles 4-scene kinetic presentation deck showcasing key product workflows and architectural highlights.',
      assignedAgent: 'video_producer',
      status: 'pending',
      toolName: 'presentation_storyboard',
      dependsOn: ['st-2'],
    },
  ];

  return { objective, subtasks, deliverableType: 'software_system' };
}


export interface MissionResumeCandidate { id?: string; prompt?: string; [key: string]: unknown; }
export interface MissionPromptResolution { prompt: string; resumed: boolean; requiresSavedMission: boolean; mission?: MissionResumeCandidate; }

export function isMissionContinuationCommand(value: string): boolean {
  const normalized = value.trim().replace(/[.!?]+$/, "").trim().toLowerCase();
  return /^(?:please\s+)?(?:start(?:\s+execution)?|continue(?:\s+(?:execution|the mission|the plan))?|resume(?:\s+(?:mission|execution))?|proceed|execute|run|go ahead|do it|carry on)(?:\s+now)?$/.test(normalized);
}

export function resolveMissionPrompt(requestedPrompt: string, activeMission?: MissionResumeCandidate | null, history: MissionResumeCandidate[] = []): MissionPromptResolution {
  if (!isMissionContinuationCommand(requestedPrompt)) return { prompt: requestedPrompt, resumed: false, requiresSavedMission: false };
  // This continuation control is scoped to the saved NSOS Technology revenue mission.
  // Never fall back to an unrelated business objective merely because it contains
  // words such as "sales", "prospect" or "outreach".
  const isMatchingMission = (item: MissionResumeCandidate) =>
    typeof item.prompt === "string" &&
    /NSOS\s+Technology/i.test(item.prompt) &&
    /\b(?:revenue|commercial|customer|sales|prospect|lead generation|outreach)\b/i.test(item.prompt);
  const candidates = [activeMission, ...history].filter(
    (item): item is MissionResumeCandidate => Boolean(item && isMatchingMission(item)),
  );
  const unique = candidates.filter((item, index) =>
    candidates.findIndex(other => other.id && item.id ? other.id === item.id : other.prompt === item.prompt) === index
  );
  const selected = unique[0];
  if (!selected?.prompt) {
    return { prompt: requestedPrompt, resumed: false, requiresSavedMission: true };
  }
  return { prompt: selected.prompt, resumed: true, requiresSavedMission: true, mission: selected };
}
