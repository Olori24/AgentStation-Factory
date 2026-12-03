import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  understandAndPlanObjective,
  isExplicitRealEstateObjective,
  isGeneratedObjectiveScopeCompatible,
  isMissionContinuationCommand,
  resolveMissionPrompt,
} from '../src/services/plannerEngine';
import { synthesizeAutonomousMission } from '../src/services/autonomousEngine';

const nsosObjective = 'Re-execute the NSOS Technology Revenue Operations assignment. Research NSOS Technology and its actual products, identify five relevant customer segments, rank three revenue opportunities, create a seven-day plan, identify five genuine prospects, draft personalised outreach messages and create a lead tracker. Do not invent research or contacts. Do not send messages or change production systems.';

describe('mission integrity', () => {
  it('does not classify a Nigerian business/revenue task as real-estate research', () => {
    assert.equal(isExplicitRealEstateObjective(nsosObjective), false);
    const plan = understandAndPlanObjective(nsosObjective);
    assert.match(plan.objective.desiredOutcome, /NSOS Technology/);
    assert.doesNotMatch(plan.objective.desiredOutcome, /real estate companies in Lagos/i);
    assert.ok(plan.subtasks.every((task) => task.status === 'pending'));
  });

  it('classifies an explicitly requested real-estate task as real estate', () => {
    assert.equal(isExplicitRealEstateObjective('Research 20 real estate developers in Lagos'), true);
  });

  it('rejects a generated plan that substitutes real estate for another objective', () => {
    assert.equal(
      isGeneratedObjectiveScopeCompatible(nsosObjective, {
        summary: 'Research 20 real estate developers in Lagos',
        subtasks: [{ title: 'Lagos real estate company discovery' }],
      }),
      false,
    );
  });

  it('does not invent completed work or passing tests in offline business mode', () => {
    const mission = synthesizeAutonomousMission('mission-test', nsosObjective);
    assert.equal(mission.currentStage, 'Plan ready — business execution not performed');
    assert.equal(mission.status, 'idle');
    assert.equal(mission.files.length, 0);
    assert.equal(mission.execution.exitCode, -1);
    assert.equal(mission.execution.testsPassed, 0);
    assert.ok(mission.subtasks?.every((task) => task.status === 'pending'));
    assert.match(mission.logs[0].message, /No market research.*was performed/);
  });

  it('does not treat a warning about the previous real-estate scope as a new request', () => {
    const correction = 'The previous assignment was incorrectly redirected into Lagos real estate developer research. Do not substitute another industry.';
    assert.equal(isExplicitRealEstateObjective(correction), false);
    const plan = understandAndPlanObjective(correction + ' Re-execute NSOS Technology revenue operations.');
    assert.equal(plan.deliverableType, 'business_operations');
    assert.match(plan.objective.desiredOutcome, /NSOS Technology revenue operations/i);
  });

  it('does not use Nigeria alone as a real-estate trigger', () => {
    assert.equal(isExplicitRealEstateObjective('Find five Nigerian healthcare providers'), false);
  });
});


describe('mission continuation routing', () => {
  const savedNsosMission = { id: 'mission-nsos-revenue', prompt: nsosObjective, status: 'idle', files: [], logs: [] };
  it('recognises short execution commands as continuation controls', () => {
    assert.equal(isMissionContinuationCommand('start execution'), true);
    assert.equal(isMissionContinuationCommand('continue'), true);
    assert.equal(isMissionContinuationCommand('resume mission'), true);
    assert.equal(isMissionContinuationCommand('build a new CRM app'), false);
  });
  it('binds a generic start command to the saved NSOS revenue mission', () => {
    const result = resolveMissionPrompt('start execution', { id: 'mission-generic', prompt: 'start execution', files: [{ name: 'unrelated.py' }] }, [savedNsosMission]);
    assert.equal(result.resumed, true);
    assert.equal(result.prompt, nsosObjective);
    assert.equal(result.mission?.id, 'mission-nsos-revenue');
  });
  it('does not inherit unrelated generic task files', () => {
    const result = resolveMissionPrompt('start execution', { id: 'mission-generic', prompt: 'start execution', files: [{ name: 'unrelated.py' }] }, [savedNsosMission]);
    assert.deepEqual(result.mission?.files, []);
  });
  it('refuses short execution commands without a saved business objective', () => {
    const result = resolveMissionPrompt('start execution', { id: 'generic', prompt: 'start execution' }, []);
    assert.equal(result.requiresSavedMission, true);
    assert.equal(result.resumed, false);
  });

  it('does not resume an unrelated saved sales or prospecting mission', () => {
    const unrelated = { id: 'mission-real-estate-sales', prompt: 'Find Lagos real estate developers and prepare a sales outreach campaign.' };
    const result = resolveMissionPrompt('start execution', unrelated, [unrelated]);
    assert.equal(result.requiresSavedMission, true);
    assert.equal(result.resumed, false);
    assert.equal(result.prompt, 'start execution');
  });

  it('prefers the saved NSOS revenue objective over a generic active mission', () => {
    const generic = { id: 'mission-generic', prompt: 'start execution', files: [{ name: 'unrelated.py' }] };
    const result = resolveMissionPrompt('continue', generic, [savedNsosMission]);
    assert.equal(result.resumed, true);
    assert.equal(result.mission?.id, 'mission-nsos-revenue');
    assert.equal(result.prompt, nsosObjective);
  });
  it('does not hijack a new explicit objective', () => {
    const result = resolveMissionPrompt('Build a new school admissions platform', savedNsosMission, [savedNsosMission]);
    assert.equal(result.resumed, false);
    assert.equal(result.prompt, 'Build a new school admissions platform');
  });
});
