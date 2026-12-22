import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { HeartHandshake, IndianRupee, Trash2, Users } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { RoleAwareWorkspace } from '../../components/layout/RoleAwareWorkspace';
import {
  Alert,
  Button,
  Card,
  Field,
  Input,
  Select,
  StatusBadge,
  Textarea,
} from '../../components/ui/primitives';

export function SponsorPage() {
  const queryClient = useQueryClient();

  const [pledgeTitle, setPledgeTitle] = useState('Campus Cleanup Safety Kits');
  const [pledgeAmount, setPledgeAmount] = useState('500');
  const pledgeConsent = true;

  const [binProjectTitle, setBinProjectTitle] = useState('Neighborhood Twin Bin Installation');
  const [itemType, setItemType] = useState('Dry/Wet Twin Dustbin Set');
  const [itemQuantity, setItemQuantity] = useState('2');
  const [preferredArea, setPreferredArea] = useState('');
  const [deliveryPreference, setDeliveryPreference] = useState<'pickup' | 'dropoff'>('dropoff');
  const [maintenanceConfirmed, setMaintenanceConfirmed] = useState(false);
  const [binConsent, setBinConsent] = useState(false);

  const [driveTitle, setDriveTitle] = useState('Weekend Neighborhood Cleanup Drive');
  const [availability, setAvailability] = useState('Saturday mornings (7 AM – 10 AM)');
  const [skills, setSkills] = useState('');
  const [notes, setNotes] = useState('');

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<string | null>(null);

  const statusInfoQuery = useQuery({
    queryKey: ['sponsor-status-info'],
    queryFn: () =>
      apiFetch<{ paymentsEnabled: boolean; note: string }>('/api/sponsorships/status-info'),
  });

  const historyQuery = useQuery({
    queryKey: ['my-sponsorships'],
    queryFn: () =>
      apiFetch<{
        sponsorships: Array<{
          id: string;
          support_type: string;
          project_title: string;
          pledge_amount_inr: number | null;
          payment_status: string;
          item_type: string | null;
          item_quantity: number | null;
          fulfillment_status: string;
          created_at: string;
        }>;
        volunteerRequests: Array<{
          id: string;
          drive_title: string;
          availability: string;
          status: string;
          decision_note: string;
          created_at: string;
        }>;
      }>('/api/sponsorships/mine'),
  });

  const submitPledge = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSubmitting('pledge');
    try {
      await apiFetch('/api/sponsorships', {
        method: 'POST',
        body: JSON.stringify({
          supportType: 'financial_pledge',
          projectTitle: pledgeTitle,
          pledgeAmountInr: Number(pledgeAmount),
          contactConsent: pledgeConsent,
        }),
      });
      setFeedback('Financial pledge intent recorded (no payment charged; pending verification/gateway onboarding).');
      await queryClient.invalidateQueries({ queryKey: ['my-sponsorships'] });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(null);
    }
  };

  const submitBinDonation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSubmitting('bin');
    try {
      await apiFetch('/api/sponsorships', {
        method: 'POST',
        body: JSON.stringify({
          supportType: 'dustbin_donation',
          projectTitle: binProjectTitle,
          itemType,
          itemQuantity: Number(itemQuantity),
          preferredArea,
          deliveryPreference,
          maintenanceConfirmed,
          contactConsent: binConsent,
        }),
      });
      setFeedback('Dustbin donation offer submitted for administrator/coordinator review.');
      setPreferredArea('');
      await queryClient.invalidateQueries({ queryKey: ['my-sponsorships'] });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(null);
    }
  };

  const submitVolunteer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSubmitting('volunteer');
    try {
      await apiFetch('/api/volunteer-requests', {
        method: 'POST',
        body: JSON.stringify({
          driveTitle,
          availability,
          skills,
          notes,
        }),
      });
      setFeedback('Volunteer request submitted. You will receive a notification when reviewed.');
      await queryClient.invalidateQueries({ queryKey: ['my-sponsorships'] });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <RoleAwareWorkspace title="Sponsor & Volunteer">
      <div className="space-y-6">
        <div className="space-y-2">
          <h2 className="text-2xl font-extrabold sm:text-3xl">Sponsor & Volunteer</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Support CleanLoop transparently through verified bin donations, cleanup volunteering, or project pledges.
          </p>
        </div>

        {statusInfoQuery.data && (
          <Alert variant="info" title="Payment & Donation Transparency">
            {statusInfoQuery.data.note} CleanLoop does not issue unverified tax-deductibility receipts or collect card numbers.
          </Alert>
        )}

        {feedback && <Alert variant="success">{feedback}</Alert>}
        {error && <Alert variant="danger">{error}</Alert>}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Card 1: Financial Support (Coming Soon until operator enables verified payment gateway) */}
          <Card className="flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--bg-sage)] text-[var(--brand-leaf)]">
                    <IndianRupee className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="text-lg font-bold">1. Financial Support</h3>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--accent-terracotta-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-terracotta)]">
                  Coming Soon
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Online financial contributions are coming soon. CleanLoop will only activate financial checkout after verified payment gateway onboarding, tax/receipt rules, and refund terms are approved.
              </p>
            </div>
            <form onSubmit={submitPledge} className="space-y-3">
              <Field label="Target Project" htmlFor="pledge-project">
                <Input
                  id="pledge-project"
                  value={pledgeTitle}
                  onChange={(e) => setPledgeTitle(e.target.value)}
                  disabled={!statusInfoQuery.data?.paymentsEnabled}
                />
              </Field>
              <Field label="Contribution Amount (INR)" htmlFor="pledge-amt">
                <Input
                  id="pledge-amt"
                  type="number"
                  min={100}
                  value={pledgeAmount}
                  onChange={(e) => setPledgeAmount(e.target.value)}
                  disabled={!statusInfoQuery.data?.paymentsEnabled}
                />
              </Field>
              <Button
                type="submit"
                className="w-full"
                disabled={!statusInfoQuery.data?.paymentsEnabled}
                loading={submitting === 'pledge'}
              >
                {statusInfoQuery.data?.paymentsEnabled
                  ? 'Proceed to Verified Checkout'
                  : 'Financial Support — Coming Soon'}
              </Button>
            </form>
          </Card>

          {/* Card 2: Donate Dustbins / Materials */}
          <Card className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--bg-sage)] text-[var(--brand-forest)]">
                <Trash2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="text-lg font-bold">2. Donate Dustbins / Gear</h3>
            </div>
            <form onSubmit={submitBinDonation} className="space-y-3">
              <Field label="Project / Purpose" htmlFor="bin-proj" required>
                <Input
                  id="bin-proj"
                  value={binProjectTitle}
                  onChange={(e) => setBinProjectTitle(e.target.value)}
                  required
                />
              </Field>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <Field label="Item Type" htmlFor="bin-type" required>
                    <Input
                      id="bin-type"
                      value={itemType}
                      onChange={(e) => setItemType(e.target.value)}
                      required
                    />
                  </Field>
                </div>
                <Field label="Qty" htmlFor="bin-qty" required>
                  <Input
                    id="bin-qty"
                    type="number"
                    min={1}
                    max={200}
                    value={itemQuantity}
                    onChange={(e) => setItemQuantity(e.target.value)}
                    required
                  />
                </Field>
              </div>
              <Field label="Preferred Area" htmlFor="bin-area" required>
                <Input
                  id="bin-area"
                  value={preferredArea}
                  onChange={(e) => setPreferredArea(e.target.value)}
                  placeholder="e.g. Gokulam Ward"
                  required
                />
              </Field>
              <Field label="Handover Preference" htmlFor="bin-deliv">
                <Select
                  id="bin-deliv"
                  value={deliveryPreference}
                  onChange={(e) => setDeliveryPreference(e.target.value as 'pickup' | 'dropoff')}
                >
                  <option value="dropoff">I can drop off at college/site</option>
                  <option value="pickup">Request volunteer pickup</option>
                </Select>
              </Field>
              <label className="flex items-start gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={maintenanceConfirmed}
                  onChange={(e) => setMaintenanceConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[var(--brand-leaf)]"
                />
                <span>Confirm maintenance responsibility will be assigned before bin installation.</span>
              </label>
              <label className="flex items-start gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={binConsent}
                  onChange={(e) => setBinConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[var(--brand-leaf)]"
                />
                <span>Consent for coordinator contact to arrange handover.</span>
              </label>
              <Button type="submit" className="w-full" loading={submitting === 'bin'}>
                Submit Donation Offer
              </Button>
            </form>
          </Card>

          {/* Card 3: Volunteer */}
          <Card className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)]">
                <Users className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="text-lg font-bold">3. Volunteer for Cleanup</h3>
            </div>
            <form onSubmit={submitVolunteer} className="space-y-3">
              <Field label="Approved Drive / Area" htmlFor="vol-drive" required>
                <Input
                  id="vol-drive"
                  value={driveTitle}
                  onChange={(e) => setDriveTitle(e.target.value)}
                  required
                />
              </Field>
              <Field label="Availability" htmlFor="vol-avail" required>
                <Input
                  id="vol-avail"
                  value={availability}
                  onChange={(e) => setAvailability(e.target.value)}
                  required
                />
              </Field>
              <Field label="Relevant Skills (Optional)" htmlFor="vol-skills">
                <Input
                  id="vol-skills"
                  value={skills}
                  onChange={(e) => setSkills(e.target.value)}
                  placeholder="Sorting, coordination, photography..."
                />
              </Field>
              <Field label="Notes" htmlFor="vol-notes">
                <Textarea
                  id="vol-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Any safety or equipment notes..."
                />
              </Field>
              <Button type="submit" variant="secondary" className="w-full" loading={submitting === 'volunteer'}>
                Submit Volunteer Application
              </Button>
            </form>
          </Card>
        </div>

        {/* History */}
        <Card className="space-y-4">
          <h3 className="flex items-center gap-2 text-lg font-bold">
            <HeartHandshake className="h-5 w-5 text-[var(--brand-leaf)]" aria-hidden="true" />
            My Pledge, Donation & Volunteer History
          </h3>
          {!historyQuery.data?.sponsorships.length && !historyQuery.data?.volunteerRequests.length ? (
            <p className="text-sm text-[var(--text-muted)]">No pledges, donations, or volunteer submissions yet.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {historyQuery.data?.sponsorships.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] p-3.5 text-sm"
                >
                  <div>
                    <p className="font-bold">{s.project_title}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {s.support_type === 'financial_pledge'
                        ? `Pledge ₹${s.pledge_amount_inr} (${s.payment_status})`
                        : `${s.item_quantity}x ${s.item_type}`}
                    </p>
                  </div>
                  <StatusBadge status={s.fulfillment_status} />
                </div>
              ))}
              {historyQuery.data?.volunteerRequests.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] p-3.5 text-sm"
                >
                  <div>
                    <p className="font-bold">{v.drive_title}</p>
                    <p className="text-xs text-[var(--text-muted)]">{v.availability}</p>
                  </div>
                  <StatusBadge status={v.status} />
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </RoleAwareWorkspace>
  );
}
