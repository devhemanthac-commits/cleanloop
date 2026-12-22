import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
} from '../../components/ui/primitives';

export function AdminSponsorshipsPage() {
  const queryClient = useQueryClient();
  const [msg, setMsg] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['admin-sponsorships'],
    queryFn: () =>
      apiFetch<{
        sponsorships: Array<{
          id: string;
          display_name: string;
          email: string;
          support_type: string;
          project_title: string;
          pledge_amount_inr: number | null;
          item_type: string | null;
          item_quantity: number | null;
          fulfillment_status: string;
        }>;
        volunteerRequests: Array<{
          id: string;
          display_name: string;
          drive_title: string;
          availability: string;
          status: string;
        }>;
      }>('/api/admin/sponsorships'),
  });

  const updateFulfillment = async (id: string, fulfillmentStatus: string) => {
    await apiFetch(`/api/admin/sponsorships/${id}/fulfillment`, {
      method: 'POST',
      body: JSON.stringify({
        fulfillmentStatus,
        adminNotes: `Updated by admin to ${fulfillmentStatus}`,
      }),
    });
    setMsg(`Sponsorship marked ${fulfillmentStatus}.`);
    await queryClient.invalidateQueries({ queryKey: ['admin-sponsorships'] });
  };

  const decideVolunteer = async (id: string, status: 'accepted' | 'declined') => {
    await apiFetch(`/api/admin/volunteer/${id}/decision`, {
      method: 'POST',
      body: JSON.stringify({ status, decisionNote: `Coordinator review: ${status}` }),
    });
    setMsg(`Volunteer request ${status}.`);
    await queryClient.invalidateQueries({ queryKey: ['admin-sponsorships'] });
  };

  return (
    <RoleAwareWorkspace title="Sponsors & Volunteers" forcedMode="admin">
      <div className="space-y-6">
        {msg && <Alert variant="success">{msg}</Alert>}

        <Card className="space-y-3">
          <h2 className="text-lg font-bold">Sponsorship & Bin Donation Fulfillment</h2>
          {(query.data?.sponsorships ?? []).map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] p-3.5 text-sm"
            >
              <div>
                <p className="font-bold">
                  {s.project_title} — {s.display_name} ({s.email})
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {s.support_type === 'financial_pledge'
                    ? `Financial Pledge ₹${s.pledge_amount_inr}`
                    : `${s.item_quantity}x ${s.item_type}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={s.fulfillment_status} />
                <Select
                  aria-label={`Fulfillment status for ${s.project_title}`}
                  value={s.fulfillment_status}
                  onChange={(e) => updateFulfillment(s.id, e.target.value)}
                  className="w-40"
                >
                  <option value="pending_review">Pending Review</option>
                  <option value="accepted">Accepted</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="fulfilled">Fulfilled</option>
                  <option value="declined">Declined</option>
                </Select>
              </div>
            </div>
          ))}
        </Card>

        <Card className="space-y-3">
          <h2 className="text-lg font-bold">Volunteer Requests</h2>
          {(query.data?.volunteerRequests ?? []).map((v) => (
            <div
              key={v.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] p-3.5 text-sm"
            >
              <div>
                <p className="font-bold">
                  {v.display_name} — {v.drive_title}
                </p>
                <p className="text-xs text-[var(--text-muted)]">Availability: {v.availability}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={v.status} />
                {v.status === 'pending' && (
                  <>
                    <Button size="sm" onClick={() => decideVolunteer(v.id, 'accepted')}>
                      Accept
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => decideVolunteer(v.id, 'declined')}>
                      Decline
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </Card>
      </div>
    </RoleAwareWorkspace>
  );
}

export function AdminInnovationsPage() {
  const queryClient = useQueryClient();
  const [msg, setMsg] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['admin-innovations'],
    queryFn: () =>
      apiFetch<{
        innovations: Array<{
          id: string;
          title: string;
          college_name: string;
          creator_name: string;
          status: string;
          published_to_showcase: number;
          admin_moderated: string;
        }>;
      }>('/api/admin/innovations'),
  });

  const moderate = async (id: string, adminModerated: 'approved' | 'hidden') => {
    await apiFetch(`/api/admin/innovations/${id}/moderate`, {
      method: 'POST',
      body: JSON.stringify({ adminModerated, reason: `Admin moderation: ${adminModerated}` }),
    });
    setMsg(`Innovation moderation updated (${adminModerated}).`);
    await queryClient.invalidateQueries({ queryKey: ['admin-innovations'] });
  };

  return (
    <RoleAwareWorkspace title="Showcase Moderation" forcedMode="admin">
      <div className="space-y-4">
        {msg && <Alert variant="success">{msg}</Alert>}
        {(query.data?.innovations ?? []).map((inn) => (
          <Card key={inn.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="text-sm">
              <p className="font-bold">{inn.title}</p>
              <p className="text-xs text-[var(--text-muted)]">
                {inn.creator_name} · {inn.college_name} · Faculty status: {inn.status} · Showcase:{' '}
                {inn.published_to_showcase === 1 ? 'Yes' : 'No'} · Moderation: {inn.admin_moderated}
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => moderate(inn.id, 'approved')}>
                Allow Public
              </Button>
              <Button size="sm" variant="danger" onClick={() => moderate(inn.id, 'hidden')}>
                Hide
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </RoleAwareWorkspace>
  );
}

export function AdminAuditPage() {
  const query = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () =>
      apiFetch<{
        logs: Array<{
          id: string;
          actor_name: string | null;
          actor_role: string;
          action: string;
          target_type: string;
          target_id: string;
          reason: string;
          created_at: string;
        }>;
      }>('/api/admin/audit'),
  });

  return (
    <RoleAwareWorkspace title="Immutable Audit Logs" forcedMode="admin">
      <Card className="overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
              <th className="py-2 pr-3">Timestamp</th>
              <th className="py-2 pr-3">Actor</th>
              <th className="py-2 pr-3">Action</th>
              <th className="py-2 pr-3">Target</th>
              <th className="py-2">Reason</th>
            </tr>
          </thead>
          <tbody>
            {(query.data?.logs ?? []).map((l) => (
              <tr key={l.id} className="border-b border-[var(--border-subtle)]/50">
                <td className="py-2 pr-3 whitespace-nowrap">
                  {new Date(l.created_at).toLocaleString()}
                </td>
                <td className="py-2 pr-3">
                  {l.actor_name || 'System'} ({l.actor_role})
                </td>
                <td className="py-2 pr-3 font-semibold">{l.action}</td>
                <td className="py-2 pr-3 font-mono text-xs">
                  {l.target_type}:{l.target_id}
                </td>
                <td className="py-2">{l.reason || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </RoleAwareWorkspace>
  );
}

export function AdminPrivacyPage() {
  const queryClient = useQueryClient();
  const [paymentsEnabled, setPaymentsEnabled] = useState(false);
  const [aiScreeningEnabled, setAiScreeningEnabled] = useState(true);
  const [retentionDays, setRetentionDays] = useState('180');
  const [maintenanceEnabled, setMaintenanceEnabled] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['admin-privacy'],
    queryFn: () =>
      apiFetch<{
        privacyRequests: Array<{
          id: string;
          display_name: string;
          email: string;
          request_type: string;
          reason: string;
          status: string;
        }>;
        contactMessages: Array<{
          id: string;
          name: string;
          email: string;
          topic: string;
          message: string;
        }>;
      }>('/api/admin/privacy'),
  });

  const handleRequest = async (id: string, status: 'completed' | 'rejected') => {
    await apiFetch(`/api/admin/privacy/${id}/decision`, {
      method: 'POST',
      body: JSON.stringify({ status, reason: `Privacy workflow marked ${status}` }),
    });
    setMsg(`Privacy request ${status}.`);
    await queryClient.invalidateQueries({ queryKey: ['admin-privacy'] });
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        paymentsEnabled,
        aiScreeningEnabled,
        evidenceRetentionDays: Number(retentionDays),
        maintenanceNotice: { enabled: maintenanceEnabled, message: maintenanceMessage },
      }),
    });
    setMsg('Platform settings updated and audited.');
  };

  return (
    <RoleAwareWorkspace title="Privacy & Platform Settings" forcedMode="admin">
      <div className="space-y-6">
        {msg && <Alert variant="success">{msg}</Alert>}

        <Card className="space-y-4">
          <h2 className="text-lg font-bold">Feature Toggles & Retention Policy</h2>
          <form onSubmit={saveSettings} className="space-y-3">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={aiScreeningEnabled}
                onChange={(e) => setAiScreeningEnabled(e.target.checked)}
                className="h-4 w-4 accent-[var(--brand-leaf)]"
              />
              <span>Enable optional Workers AI advisory waste screening</span>
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={paymentsEnabled}
                onChange={(e) => setPaymentsEnabled(e.target.checked)}
                className="h-4 w-4 accent-[var(--brand-leaf)]"
              />
              <span>Mark hosted payment onboarding active (keep false until verified payment gateway setup)</span>
            </label>
            <Field label="Evidence Retention Window (Days)" htmlFor="adm-ret">
              <Input
                id="adm-ret"
                type="number"
                min={30}
                max={730}
                value={retentionDays}
                onChange={(e) => setRetentionDays(e.target.value)}
              />
            </Field>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={maintenanceEnabled}
                onChange={(e) => setMaintenanceEnabled(e.target.checked)}
                className="h-4 w-4 accent-[var(--brand-leaf)]"
              />
              <span>Show global maintenance notice banner</span>
            </label>
            {maintenanceEnabled && (
              <Input
                aria-label="Maintenance banner text"
                value={maintenanceMessage}
                onChange={(e) => setMaintenanceMessage(e.target.value)}
                placeholder="Scheduled maintenance window..."
              />
            )}
            <Button type="submit">Save Global Settings</Button>
          </form>
        </Card>

        <Card className="space-y-3">
          <h3 className="text-lg font-bold">Data Export & Deletion Queue</h3>
          {(query.data?.privacyRequests ?? []).map((pr) => (
            <div
              key={pr.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] p-3.5 text-sm"
            >
              <div>
                <p className="font-bold">
                  {pr.display_name} ({pr.email}) — {pr.request_type}
                </p>
                <p className="text-xs text-[var(--text-muted)]">{pr.reason}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={pr.status} />
                {pr.status === 'pending' && (
                  <>
                    <Button size="sm" onClick={() => handleRequest(pr.id, 'completed')}>
                      Complete
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => handleRequest(pr.id, 'rejected')}>
                      Reject
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </Card>

        <Card className="space-y-3">
          <h3 className="text-lg font-bold">Public Contact Inquiries</h3>
          {(query.data?.contactMessages ?? []).map((m) => (
            <div key={m.id} className="rounded-2xl bg-[var(--bg-sage-muted)] p-3.5 text-sm">
              <p className="font-bold">
                {m.name} ({m.email}) · {m.topic}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{m.message}</p>
            </div>
          ))}
        </Card>
      </div>
    </RoleAwareWorkspace>
  );
}
