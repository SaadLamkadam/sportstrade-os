"use client";

import { useState } from "react";
import Link from "next/link";
import { ShoppingBag, Coins, CheckCircle2, Plus, Store } from "lucide-react";
import { ErpShell } from "@/components/ErpShell";
import { useTrade } from "@/components/TradeProvider";
import { CrudModal, DataGridToolbar, exportRowsToCsv } from "@/components/CrudTableControls";
import { canRole } from "@/lib/auth/rbac";

type ChannelType = "B2C_WEB" | "CLUB_MICROSHOP" | "OUTLET_POS" | "B2B_PORTAL";

const CHANNEL_LABELS: Record<ChannelType, string> = {
  B2C_WEB: "Flagship B2C",
  CLUB_MICROSHOP: "Club Micro-Shop",
  OUTLET_POS: "Outlet & POS",
  B2B_PORTAL: "B2B Portal",
};

export default function ShopsPage() {
  const { snap, role, loading, callApi } = useTrade();
  const canManageShops = canRole(role, "shops:manage");
  const isRetailer = role === "retailer";
  const [search, setSearch] = useState("");
  const [channelFilter, setChannelFilter] = useState("ALL");
  const [note, setNote] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    slug: "",
    name: "",
    channel: "CLUB_MICROSHOP" as ChannelType,
    discountPct: 15,
    vatRatePct: 18,
    tagline: "Custom storefront powered by SportsTrade OS.",
  });

  const shops = snap?.shops ?? [];
  const filtered = shops.filter((sh) => {
    const q = search.trim().toLowerCase();
    const matchQ = !q || `${sh.name} ${sh.slug} ${sh.channel}`.toLowerCase().includes(q);
    const matchC = channelFilter === "ALL" || sh.channel === channelFilter;
    return matchQ && matchC;
  });

  const totalRev = shops.reduce((acc, s) => acc + s.grossRevenueEur, 0);
  const totalMargin = shops.reduce((acc, s) => acc + s.realizedMarginEur, 0);
  const totalOutletRefurb = shops.reduce((acc, s) => acc + s.outletRefurbUnits, 0);

  const saveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await callApi("Save shop", "/api/v1/shops", {
      method: "POST",
      body: {
        action: "upsert",
        slug: form.slug || form.name,
        name: form.name,
        channel: form.channel,
        discountPct: Number(form.discountPct),
        vatRatePct: Number(form.vatRatePct),
        tagline: form.tagline,
      },
    });
    if (res.ok) {
      setNote(`Saved shop "${form.name}". Open its live storefront to place orders.`);
      setModalOpen(false);
    }
  };

  const cloneOne = async (slug: string) => {
    await callApi(`Clone ${slug}`, "/api/v1/shops", {
      method: "POST",
      body: { action: "clone", sourceSlug: slug },
    });
    setNote(`Cloned shop ${slug}.`);
  };

  const toggleActive = async (sh: (typeof shops)[number]) => {
    await callApi(`Toggle ${sh.slug}`, "/api/v1/shops", {
      method: "POST",
      body: { action: "upsert", ...sh, active: !sh.active },
    });
    setNote(`${sh.name} is now ${!sh.active ? "Active" : "Paused"}.`);
  };

  return (
    <ErpShell breadcrumb="Shops & Storefronts">
      <section className="card shadow-sm mb-3 st-band-compact" aria-label="Shops header">
        <div className="row g-3 align-items-center">
          <div className="col-lg-7">
            <h1 className="mb-1">Shops &amp; Storefronts</h1>
            <p className="text-body-secondary mb-0">
              Create, clone, and run B2C, club, outlet, and wholesale shops from one stock ledger.
            </p>
          </div>
          <div className="col-lg-5 d-flex flex-wrap gap-2 justify-content-lg-end">
            {canManageShops && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={loading}
                onClick={() => {
                  setForm({
                    slug: "",
                    name: "",
                    channel: "CLUB_MICROSHOP",
                    discountPct: 15,
                    vatRatePct: 18,
                    tagline: "Custom club storefront powered by SportsTrade OS.",
                  });
                  setModalOpen(true);
                }}
              >
                <Plus size={16} aria-hidden="true" />
                <span>Get Started: Create Shop</span>
              </button>
            )}
            <Link href="/store/malta-athletics" className="btn btn-outline-secondary">
              Visit Flagship Store
            </Link>
          </div>
        </div>
      </section>

      {note && (
        <div className="alert alert-success mb-3" role="status">
          {note}
        </div>
      )}

      <section className="row g-3 mb-3" aria-label="Shop summary">
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Active Shops</div>
              <div className="fs-3 fw-bold num">{shops.filter((s) => s.active).length}</div>
              <div className="small text-body-secondary">Live storefronts.</div>
            </div>
            <span className="st-kpi-icon st-tone-cobalt" aria-hidden="true"><Store size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Gross Revenue</div>
              <div className="fs-3 fw-bold num">EUR {totalRev.toLocaleString()}</div>
              <div className="small text-body-secondary">All channels combined.</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><Coins size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Realized Margin</div>
              <div className="fs-3 fw-bold num">{isRetailer ? "Restricted" : `EUR ${totalMargin.toLocaleString()}`}</div>
              <div className="small text-body-secondary">{isRetailer ? "Internal role only." : "Net of landed cost."}</div>
            </div>
            <span className="st-kpi-icon st-tone-teal" aria-hidden="true"><CheckCircle2 size={20} /></span>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="st-kpi-card shadow-sm">
            <div>
              <div className="small text-body-secondary mb-1">Outlet Refurb Units</div>
              <div className="fs-3 fw-bold num">{totalOutletRefurb}</div>
              <div className="small text-body-secondary">From Grade B returns.</div>
            </div>
            <span className="st-kpi-icon st-tone-amber" aria-hidden="true"><ShoppingBag size={20} /></span>
          </div>
        </div>
      </section>

      <section className="card shadow-sm st-band-workspace" aria-label="Shop directory">
        <DataGridToolbar
          searchId="shop-dir-search"
          searchLabel="Search shops"
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Try Valletta or Outlet"
          filters={[
            {
              id: "shop-channel-filter",
              label: "Channel",
              value: channelFilter,
              onChange: setChannelFilter,
              options: [
                { value: "ALL", label: "All channels" },
                { value: "B2C_WEB", label: "Flagship B2C" },
                { value: "CLUB_MICROSHOP", label: "Club Micro-Shop" },
                { value: "OUTLET_POS", label: "Outlet & POS" },
                { value: "B2B_PORTAL", label: "B2B Portal" },
              ],
            },
          ]}
          totalShowing={filtered.length}
          totalAll={shops.length}
          onExportCsv={() =>
            exportRowsToCsv(
              "sportstrade-shops.csv",
              ["Slug", "Name", "Channel", "Discount %", "VAT %", "Revenue EUR", "Margin EUR", "Active"],
              filtered.map((s) => [s.slug, s.name, s.channel, s.discountPct, s.vatRatePct, s.grossRevenueEur, s.realizedMarginEur, s.active ? "Yes" : "No"]),
            )
          }
        />

        <div className="table-responsive border rounded" tabIndex={0}>
          <table className="table table-hover align-middle mb-0">
            <caption className="visually-hidden">Managed multi-channel shops</caption>
            <thead>
              <tr>
                <th scope="col">Shop Name</th>
                <th scope="col">Channel</th>
                <th scope="col" className="text-end">Discount / VAT</th>
                <th scope="col" className="text-end">Revenue</th>
                <th scope="col">Status</th>
                <th scope="col" className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((sh) => (
                <tr key={sh.slug}>
                  <td>
                    <div className="fw-semibold">{sh.name}</div>
                    <div className="small text-body-secondary num">/store/{sh.slug}</div>
                  </td>
                  <td>{CHANNEL_LABELS[sh.channel]}</td>
                  <td className="num text-end">-{sh.discountPct}% / {sh.vatRatePct}% VAT</td>
                  <td className="num text-end fw-semibold">EUR {sh.grossRevenueEur.toLocaleString()}</td>
                  <td>
                    <span className={`st-status ${sh.active ? "st-tone-teal" : "st-tone-amber"}`}>
                      {sh.active ? "Live" : "Paused"}
                    </span>
                  </td>
                  <td className="text-end">
                    <div className="d-inline-flex flex-wrap gap-2 justify-content-end">
                      <Link href={`/store/${sh.slug}`} className="btn btn-outline-secondary btn-sm-table">
                        Open Store
                      </Link>
                      {canManageShops && (
                        <>
                          <button type="button" className="btn btn-outline-secondary btn-sm-table" disabled={loading} onClick={() => cloneOne(sh.slug)}>
                            Clone
                          </button>
                          <button type="button" className="btn btn-outline-secondary btn-sm-table" disabled={loading} onClick={() => toggleActive(sh)}>
                            {sh.active ? "Pause" : "Activate"}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <CrudModal open={modalOpen} title="Create New Shop" onClose={() => setModalOpen(false)}>
        <form onSubmit={saveShop}>
          <div className="row g-3">
            <div className="col-md-6">
              <label htmlFor="sh-name" className="form-label small fw-semibold">Shop Name</label>
              <input
                id="sh-name"
                className="form-control"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Sliema Triathlon Club Shop"
              />
            </div>
            <div className="col-md-6">
              <label htmlFor="sh-slug" className="form-label small fw-semibold">URL Slug</label>
              <input
                id="sh-slug"
                className="form-control"
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="sliema-tri-club"
              />
            </div>
            <div className="col-md-4">
              <label htmlFor="sh-chan" className="form-label small fw-semibold">Channel Type</label>
              <select
                id="sh-chan"
                className="form-select"
                value={form.channel}
                onChange={(e) => setForm({ ...form, channel: e.target.value as ChannelType })}
              >
                <option value="B2C_WEB">Flagship B2C</option>
                <option value="CLUB_MICROSHOP">Club Micro-Shop</option>
                <option value="OUTLET_POS">Outlet &amp; POS</option>
                <option value="B2B_PORTAL">B2B Portal</option>
              </select>
            </div>
            <div className="col-md-4">
              <label htmlFor="sh-disc" className="form-label small fw-semibold">Shop Discount %</label>
              <input
                id="sh-disc"
                type="number"
                min={0}
                max={60}
                className="form-control"
                value={form.discountPct}
                onChange={(e) => setForm({ ...form, discountPct: Number(e.target.value) })}
              />
            </div>
            <div className="col-md-4">
              <label htmlFor="sh-vat" className="form-label small fw-semibold">VAT Rate %</label>
              <input
                id="sh-vat"
                type="number"
                min={0}
                max={27}
                className="form-control"
                value={form.vatRatePct}
                onChange={(e) => setForm({ ...form, vatRatePct: Number(e.target.value) })}
              />
            </div>
          </div>
          <div className="d-flex justify-content-end gap-2 mt-4">
            <button type="button" className="btn btn-outline-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>Save Shop</button>
          </div>
        </form>
      </CrudModal>
    </ErpShell>
  );
}
