import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
const mocks = vi.hoisted(() => ({ authUserId: vi.fn(), rpc: vi.fn() }))
vi.mock('@/lib/auth/student-session', () => ({ getStudentAuthUserId: mocks.authUserId }))
vi.mock('@/lib/server/database', () => ({ createServiceClient: () => ({ rpc: mocks.rpc }) }))
import * as route from '@/app/(student)/student/assignments/[assignmentId]/exploration/route'
import { assignmentIsOpen, isSupportedExploration } from '@/lib/activities/availability'
const authUser = '33333333-3333-3333-3333-333333333333'
const assignment = '11111111-1111-1111-1111-111111111111'
const segmentId = '22222222-2222-2222-2222-222222222222'
const event = { segmentId, sequence: 1, event: 'pulse', engaged: false }
const post = (body: unknown = event, headers: Record<string, string> = {}, assignmentId = assignment) =>
  route.POST(new Request(`http://localhost/student/assignments/${assignmentId}/exploration`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...headers },
    body: JSON.stringify(body),
  }), { params: Promise.resolve({ assignmentId }) })

beforeEach(() => {
  vi.resetAllMocks()
  mocks.authUserId.mockResolvedValue(authUser)
  mocks.rpc.mockResolvedValue({ data: 'tracking', error: null })
})
describe('automatic exploration HTTP boundary', () => {
  it('only exports POST, so rendering and prefetching cannot write', () => {
    expect(Object.keys(route)).toEqual(['POST'])
  })
  it('uses verified auth identity in a single RPC without passing grades, duration, or timestamps', async () => {
    const response = await post({ ...event, score: 100, duration: 3600, startedAt: 'fake', studentId: 'other' })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'tracking' })
    expect(mocks.rpc).toHaveBeenCalledWith('record_assignment_exploration', {
      p_auth_user_id: authUser, p_assignment_id: assignment,
      p_segment_id: segmentId, p_sequence: 1, p_event: 'pulse', p_engaged: false,
    })
  })
  it('rejects an expired, missing, or malformed auth claim before database access', async () => {
    mocks.authUserId.mockResolvedValue(null)
    expect((await post()).status).toBe(401)
    mocks.authUserId.mockResolvedValue('not-a-uuid')
    expect((await post()).status).toBe(401)
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
  it.each([
    { ...event, segmentId: 'bad' }, { ...event, sequence: 0 }, { ...event, sequence: 2.1 },
    { ...event, sequence: 2_147_483_648 }, { ...event, event: 'complete' }, { ...event, engaged: null },
  ])('rejects an invalid stream event before database access (%o)', async (body) => {
    expect((await post(body)).status).toBe(400)
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
  it('rejects invalid assignment IDs, cross-origin requests, and non-JSON bodies', async () => {
    expect((await post(event, {}, 'bad')).status).toBe(400)
    expect((await post(event, { 'sec-fetch-site': 'same-site' })).status).toBe(403)
    expect((await post(event, { 'content-type': 'text/plain' })).status).toBe(415)
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
  it('distinguishes access revocation from transient tracking failure', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: '42501' } })
    expect((await post()).status).toBe(403)
    mocks.rpc.mockResolvedValue({ data: null, error: { code: '08006' } })
    expect((await post()).status).toBe(503)
  })
  it.each(['review', 'interaction_required'])('returns the database quiz cutoff state (%s)', async (status) => {
    mocks.rpc.mockResolvedValue({ data: status, error: null })
    const response = await post({ ...event, event: 'stop', sequence: 2 })
    expect(await response.json()).toEqual({ status })
  })
  it('matches the inclusive open and exclusive close boundaries', () => {
    expect(assignmentIsOpen(null, null, 1000)).toBe(true)
    expect(assignmentIsOpen(new Date(1000).toISOString(), new Date(2000).toISOString(), 1000)).toBe(true)
    expect(assignmentIsOpen(null, new Date(1000).toISOString(), 1000)).toBe(false)
    expect(assignmentIsOpen(new Date(2000).toISOString(), null, 1000)).toBe(false)
  })
  it('only offers existing explorations with matching precision', () => {
    expect(isSupportedExploration('lewis_diagram')).toBe(true)
    expect(isSupportedExploration('measurement_ruler_hundredths')).toBe(true)
    expect(isSupportedExploration('measurement_graduated_cylinder')).toBe(true)
    expect(isSupportedExploration('measurement_graduated_cylinder_whole')).toBe(true)
    expect(isSupportedExploration('measurement_ruler_tenths')).toBe(true)
    expect(isSupportedExploration('lewis_structures_ionic')).toBe(true)
    expect(isSupportedExploration('bohr_model_intro')).toBe(true)
    expect(isSupportedExploration('bohr_model_stability')).toBe(true)
    expect(isSupportedExploration('future_activity')).toBe(false)
  })
})
