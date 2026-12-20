import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { dispatchApi } from '@/features/dispatch/api'
import { describeEvent } from '@/features/audit/labels'
import { verificationApi } from '@/features/verification/api'
import { DiscrepanciesPage, OverviewPage } from '@/pages/admin/verification/pages'
import { ReceiptPage } from '@/pages/shelter/pages'
import VerifyPage from '@/pages/shelter/VerifyPage'
import { ApiError } from '@/services/apiClient'
import { inTransit } from '@/test/dispatchFixtures'
import { renderPage } from '@/test/fixtures'
import type { AuditEvent, DeliveryReceipt, Discrepancy, VerifiableDelivery } from '@/types/api'

const ID = 'DEL-AAAABBBBCCCCDDDD'
const CODE = `WARMESH:v1:${ID}:${'a1_-'.repeat(10)}xyz`
const AT = '2026-01-04T00:00:00.000Z'

const found: VerifiableDelivery = {
  deliveryId: ID,
  status: 'AWAITING_VERIFICATION',
  centreName: 'North Depot',
  shelterName: 'River Hall',
  volunteerName: 'Test Volunteer',
  itemType: 'BLANKETS',
  expectedQuantity: 40,
  pickedUpAt: AT,
  arrivedAt: AT,
  codeExpiresAt: AT,
  version: 4,
}

const receipt: DeliveryReceipt = {
  receiptId: 'RCP-1',
  deliveryId: ID,
  parentDeliveryId: null,
  requestId: 'REQ-1',
  centreId: 'CTR-1',
  centreName: 'North Depot',
  shelterId: 'SHL-1',
  shelterName: 'River Hall',
  volunteerId: 'VOL-1',
  volunteerName: 'Test Volunteer',
  itemType: 'BLANKETS',
  expectedQuantity: 40,
  receivedQuantity: 40,
  pickedUpAt: AT,
  arrivedAt: AT,
  verifiedAt: AT,
  verifiedByName: 'Test Manager',
  verificationMethod: 'QR',
  status: 'DELIVERED',
}

const discrepancy: Discrepancy = {
  discrepancyId: 'DSC-1',
  deliveryId: ID,
  deliveryStatus: 'REQUIRES_REVIEW',
  centreName: 'North Depot',
  shelterId: 'SHL-1',
  shelterName: 'River Hall',
  volunteerId: 'VOL-1',
  volunteerName: 'Test Volunteer',
  itemType: 'BLANKETS',
  expectedQuantity: 40,
  reportedQuantity: 35,
  difference: -5,
  reason: 'MISSING',
  condition: null,
  custody: 'AT_SHELTER',
  notes: null,
  status: 'OPEN',
  reportedByName: 'Test Manager',
  createdAt: AT,
  resolution: null,
  resolutionDetails: null,
  resolvedByName: null,
  resolvedAt: null,
  version: 1,
}

// No real camera exists here. What the page does with one is what matters.
type OnResult = (result: { getText: () => string } | undefined, error: undefined, controls: { stop: () => void }) => void
const camera = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn(), devices: [] as { deviceId: string; label: string }[] }))
vi.mock('@zxing/browser', () => ({
  BrowserQRCodeReader: class {
    static listVideoInputDevices = async () => camera.devices
    decodeFromConstraints = camera.start
  },
}))
/** Lets the camera see a code, as often as a real one would report it. */
const see = (text: string, times = 1) =>
  act(async () => {
    const onResult = camera.start.mock.lastCall?.[2] as OnResult
    for (let i = 0; i < times; i++) onResult({ getText: () => text }, undefined, { stop: camera.stop })
  })
const denied = () => Object.assign(new Error('denied'), { name: 'NotAllowedError' })

beforeEach(() => {
  camera.start.mockReset().mockResolvedValue({ stop: camera.stop })
  camera.stop.mockReset()
  camera.devices = []
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn() } })
  vi.spyOn(verificationApi, 'receipts').mockResolvedValue({ items: [], truncated: false })
  vi.spyOn(verificationApi, 'validate').mockResolvedValue(found)
})

const open = () =>
  renderPage(
    <>
      <Link to="/elsewhere">Leave</Link>
      <Routes>
        <Route path="/shelter/verify/:step?" element={<VerifyPage />} />
        <Route path="/elsewhere" element={<p>Elsewhere</p>} />
      </Routes>
    </>,
    '/shelter/verify',
  )
const click = async (name: string) => userEvent.click(await screen.findByRole('button', { name }))
async function scan() {
  await click('Start scanner')
  await screen.findByText(/Camera is on/)
  await see(CODE)
  await screen.findByText('Delivery details')
}

describe('The scanner', () => {
  it('asks for the rear camera only when started', async () => {
    open()
    expect(camera.start).not.toHaveBeenCalled()
    await click('Start scanner')
    await screen.findByText(/Camera is on/)
    expect(camera.start.mock.lastCall?.[0]).toEqual({ video: { facingMode: { ideal: 'environment' } } })
  })

  it('switches between cameras', async () => {
    camera.devices = [
      { deviceId: 'front', label: 'Front camera' },
      { deviceId: 'back', label: 'Back camera' },
    ]
    open()
    await click('Start scanner')
    await userEvent.selectOptions(await screen.findByLabelText('Camera'), 'Back camera')
    await waitFor(() => expect(camera.start.mock.lastCall?.[0]).toEqual({ video: { deviceId: { exact: 'back' } } }))
    expect(camera.stop).toHaveBeenCalled()
  })

  it('explains a blocked camera, and leaves the complete code as a way on', async () => {
    camera.start.mockRejectedValue(denied())
    open()
    await click('Start scanner')
    expect(await screen.findByText(/The camera is blocked/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/Enter the complete code/), CODE)
    await click('Check code')
    expect(await screen.findByText('Delivery details')).toBeInTheDocument()
  })

  it('looks a delivery up once, however often the camera reports the code', async () => {
    open()
    await click('Start scanner')
    await screen.findByText(/Camera is on/)
    await see(CODE, 5)
    expect(await screen.findByText('Delivery details')).toBeInTheDocument()
    expect(verificationApi.validate).toHaveBeenCalledTimes(1)
    expect(camera.stop).toHaveBeenCalled()
  })

  it('ignores other codes, and refuses a delivery ID without its secret', async () => {
    open()
    await click('Start scanner')
    await screen.findByText(/Camera is on/)
    await see('https://example.com')
    expect(screen.getByText(/not a WarmMesh delivery code/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/Enter the complete code/), ID)
    await click('Check code')
    expect(await screen.findByText(/Enter the complete code, starting/)).toBeInTheDocument()
    expect(verificationApi.validate).not.toHaveBeenCalled()
  })

  it('shows why the server refused a code', async () => {
    vi.mocked(verificationApi.validate).mockRejectedValue(new ApiError(409, 'CODE_EXPIRED', 'This code has expired.'))
    open()
    await click('Start scanner')
    await screen.findByText(/Camera is on/)
    await see(CODE)
    expect(await screen.findByText('This code has expired.')).toBeInTheDocument()
    expect(screen.queryByText('Delivery details')).not.toBeInTheDocument()
  })

  it('releases the camera when the page is left', async () => {
    open()
    await click('Start scanner')
    await screen.findByText(/Camera is on/)
    await userEvent.click(screen.getByRole('link', { name: 'Leave' }))
    expect(await screen.findByText('Elsewhere')).toBeInTheDocument()
    expect(camera.stop).toHaveBeenCalled()
  })
})

describe('Confirming receipt', () => {
  it('needs the expected quantity and the statement, then shows the stored receipt', async () => {
    let answer: (value: DeliveryReceipt) => void = () => {}
    const confirm = vi.spyOn(verificationApi, 'confirm').mockReturnValue(new Promise((resolve) => (answer = resolve)))
    open()
    await scan()
    await userEvent.type(screen.getByLabelText('Usable quantity received'), '35')
    await click('Confirm delivery')
    expect(await screen.findByText(/report a discrepancy/)).toBeInTheDocument()
    expect(screen.getByText(/Confirm that the supplies were received/)).toBeInTheDocument()
    expect(confirm).not.toHaveBeenCalled()

    await userEvent.clear(screen.getByLabelText('Usable quantity received'))
    await userEvent.type(screen.getByLabelText('Usable quantity received'), '40')
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.dblClick(screen.getByRole('button', { name: 'Confirm delivery' }))
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1))
    expect(confirm.mock.calls[0][0]).toEqual({ verificationCode: CODE, receivedQuantity: 40, expectedDeliveryVersion: 4 })
    expect(screen.queryByText('Delivery verified successfully')).not.toBeInTheDocument()

    await act(async () => answer(receipt))
    expect(await screen.findByText('Delivery verified successfully')).toBeInTheDocument()
    expect(screen.getByText('RCP-1')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain(CODE)
  })

  it('shows no success when the server does not confirm, and repeats with the same key', async () => {
    const confirm = vi.spyOn(verificationApi, 'confirm').mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'No connection.')).mockResolvedValueOnce(receipt)
    open()
    await scan()
    await userEvent.type(screen.getByLabelText('Usable quantity received'), '40')
    await userEvent.click(screen.getByRole('checkbox'))
    await click('Confirm delivery')
    expect(await screen.findByText(/^No connection\. It is safe to submit again/)).toBeInTheDocument()
    expect(screen.queryByText('Delivery verified successfully')).not.toBeInTheDocument()
    await click('Confirm delivery')
    expect(await screen.findByText('Delivery verified successfully')).toBeInTheDocument()
    expect(confirm.mock.calls[1][1]).toBe(confirm.mock.calls[0][1])
  })

  it('reports a different count without recording a delivery', async () => {
    const confirm = vi.spyOn(verificationApi, 'confirm')
    const report = vi.spyOn(verificationApi, 'report').mockResolvedValue(discrepancy)
    open()
    await scan()
    await click('Report quantity discrepancy')
    await userEvent.type(screen.getByLabelText('Usable quantity counted'), '35')
    await userEvent.selectOptions(screen.getByLabelText('Reason'), 'Missing supplies')
    await userEvent.selectOptions(screen.getByLabelText('Where the supplies are now'), 'At the shelter')
    await click('Send report')
    expect(await screen.findByText('Discrepancy reported')).toBeInTheDocument()
    expect(report.mock.calls[0][0]).toMatchObject({ reportedQuantity: 35, reason: 'MISSING', custody: 'AT_SHELTER', expectedDeliveryVersion: 4 })
    expect(confirm).not.toHaveBeenCalled()
  })
})

it('shows a stored receipt by its delivery', async () => {
  const load = vi.spyOn(verificationApi, 'receipt').mockResolvedValue(receipt)
  renderPage(
    <Routes>
      <Route path="/shelter/delivery-receipts/:deliveryId" element={<ReceiptPage />} />
    </Routes>,
    `/shelter/delivery-receipts/${ID}`,
  )
  expect(await screen.findByText('40 blankets received by River Hall')).toBeInTheDocument()
  expect(load.mock.calls[0][0]).toBe(ID)
})

describe('The admin module', () => {
  beforeEach(() => {
    vi.spyOn(verificationApi, 'summary').mockResolvedValue({
      awaitingVerification: 1,
      verifiedDeliveries: 3,
      reportedDiscrepancies: 2,
      openDiscrepancies: 1,
      verifiedItems: [{ itemType: 'BLANKETS', quantity: 120 }],
      generatedAt: AT,
    })
    vi.spyOn(verificationApi, 'awaiting').mockResolvedValue([inTransit({ deliveryId: ID, status: 'AWAITING_VERIFICATION', arrivedAt: AT })])
    vi.spyOn(verificationApi, 'receipts').mockResolvedValue({ items: [receipt], truncated: false })
    vi.spyOn(verificationApi, 'history').mockResolvedValue({ items: [], truncated: false })
    vi.spyOn(verificationApi, 'discrepancies').mockResolvedValue([discrepancy])
    vi.spyOn(verificationApi, 'discrepancy').mockResolvedValue(discrepancy)
    vi.spyOn(dispatchApi, 'volunteers').mockResolvedValue([])
  })

  it('shows what the server counted, and no way to complete a delivery', async () => {
    renderPage(<OverviewPage />, '/admin/verification')
    expect((await screen.findByText('120')).previousSibling).toHaveTextContent('Blankets')
    // One waits and one was verified.
    expect(await screen.findAllByRole('link', { name: '40 blankets to River Hall' })).toHaveLength(2)
    expect(screen.queryByRole('button', { name: /verify|confirm|deliver|complete/i })).not.toBeInTheDocument()
  })

  it('resolves a report with a reason, and leaves the verification to the shelter', async () => {
    const resolve = vi.spyOn(verificationApi, 'resolve').mockResolvedValue({ ...discrepancy, status: 'RESOLVED' })
    renderPage(<DiscrepanciesPage />, '/admin/verification/discrepancies')
    const table = within(await screen.findByRole('table', { name: 'Discrepancies' }))
    expect(await table.findByText('35 of 40')).toBeInTheDocument()
    await click('Review the discrepancy at River Hall')
    await click('Resolve')
    expect(await screen.findByText('Choose what happens next.')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('What happens next'), 'Accept the count and write off 5')
    expect(screen.getByText(/lowered to 35/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Explanation'), 'Five were lost on the way')
    await click('Resolve')
    await waitFor(() =>
      expect(resolve).toHaveBeenCalledWith('DSC-1', { resolution: 'QUANTITY_CORRECTED', details: 'Five were lost on the way', version: 1 }),
    )
  })

  it('describes the audit events of a verification', () => {
    const event = (action: AuditEvent['action'], details: AuditEvent['details']) =>
      describeEvent(
        { eventId: 'E', entityType: 'DELIVERY', entityId: ID, action, performedBy: 'u', performedByName: 'U', timestamp: AT, details } as AuditEvent,
        () => 'River Hall',
      )
    const supplies = { quantity: 40, itemType: 'BLANKETS' }
    expect(event('DELIVERY_VERIFIED', supplies)).toMatch(/received and counted/)
    expect(event('DISCREPANCY_REPORTED', { ...supplies, reportedQuantity: 35, reason: 'MISSING' })).toMatch(/counted 35. Missing supplies/)
    expect(event('DISCREPANCY_RESOLVED', { ...supplies, resolution: 'RECOUNT', reason: 'Please count again' })).toMatch(/recount. Please count again/)
  })
})
