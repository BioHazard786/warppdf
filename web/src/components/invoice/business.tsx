import { Button } from "@/components/ui/button";
import { FieldGroup, FieldLegend, FieldSeparator, FieldSet } from "@/components/ui/field";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { stateOf, validGstin } from "@/lib/gst";
import type { Seller } from "@/lib/invoice-db";

import { AreaField, ImageField, Labelled, StateField, TextField } from "./fields";

export const gstinError = (v: string) =>
  v && !validGstin(v) ? "Not a valid GSTIN: 15 characters, the last is a check digit." : undefined;

/** The seller block, edited once and carried to every new document. */
export function BusinessSheet({
  open,
  onOpenChange,
  seller,
  accent,
  onSeller,
  onAccent,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  seller: Seller;
  accent: string;
  onSeller: (patch: Partial<Seller>) => void;
  onAccent: (accent: string) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-lg data-[side=right]:sm:max-w-lg">
        <SheetHeader className="border-b">
          <SheetTitle>Your business</SheetTitle>
          <SheetDescription>
            On every document you make. Saved on this device only.
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-4">
          <FieldGroup>
            <FieldSet>
              <FieldLegend>Details</FieldLegend>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  label="Business name"
                  className="sm:col-span-2"
                  autoComplete="organization"
                  value={seller.name}
                  onValue={(name) => onSeller({ name })}
                />
                <TextField
                  label="GSTIN"
                  className="[&_input]:font-mono"
                  maxLength={15}
                  hint="Fills in the state and PAN."
                  error={gstinError(seller.gstin)}
                  value={seller.gstin}
                  onValue={(v) => {
                    const gstin = v.toUpperCase().trim();
                    onSeller({
                      gstin,
                      state: stateOf(gstin) || seller.state,
                      pan: gstin.length === 15 ? gstin.slice(2, 12) : seller.pan,
                    });
                  }}
                />
                <TextField
                  label="PAN"
                  maxLength={10}
                  value={seller.pan}
                  onValue={(pan) => onSeller({ pan: pan.toUpperCase() })}
                />
                <AreaField
                  label="Address"
                  className="sm:col-span-2"
                  value={seller.address}
                  onValue={(address) => onSeller({ address })}
                />
                <StateField
                  label="State"
                  className="sm:col-span-2"
                  value={seller.state}
                  onValue={(state) => onSeller({ state })}
                />
                <TextField
                  label="Phone"
                  type="tel"
                  value={seller.phone}
                  onValue={(phone) => onSeller({ phone })}
                />
                <TextField
                  label="Email"
                  type="email"
                  value={seller.email}
                  onValue={(email) => onSeller({ email })}
                />
              </div>
            </FieldSet>
            <FieldSeparator />
            <FieldSet>
              <FieldLegend>Payment</FieldLegend>
              <TextField
                label="UPI ID"
                placeholder="name@bank"
                hint="Invoices get a QR code with the amount filled in."
                value={seller.upi}
                onValue={(upi) => onSeller({ upi: upi.trim() })}
              />
              <AreaField
                label="Bank details"
                placeholder={"Bank, account number\nIFSC"}
                value={seller.bank}
                onValue={(bank) => onSeller({ bank })}
              />
              <AreaField
                label="Terms"
                placeholder="Payment due in 15 days."
                value={seller.terms}
                onValue={(terms) => onSeller({ terms })}
              />
            </FieldSet>
            <FieldSeparator />
            <FieldSet>
              <FieldLegend>Look</FieldLegend>
              <div className="grid gap-4 sm:grid-cols-2">
                <ImageField
                  label="Logo"
                  value={seller.logo}
                  onValue={(logo) => onSeller({ logo })}
                />
                <ImageField
                  label="Signature"
                  value={seller.signature}
                  onValue={(signature) => onSeller({ signature })}
                />
              </div>
              <Labelled label="Accent colour" hint="The title and total on the document.">
                {(id) => (
                  <div className="flex items-center gap-2">
                    {["#18181b", "#1d4ed8", "#047857", "#b45309", "#be123c", "#6d28d9"].map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Accent ${c}`}
                        aria-pressed={accent === c}
                        onClick={() => onAccent(c)}
                        className="size-7 rounded-full ring-offset-2 ring-offset-background outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:ring-2 aria-pressed:ring-foreground"
                        style={{ background: c }}
                      />
                    ))}
                    <input
                      id={id}
                      type="color"
                      value={accent}
                      onChange={(e) => onAccent(e.target.value)}
                      className="size-7 cursor-pointer rounded-full border bg-transparent"
                      aria-label="Custom accent colour"
                    />
                  </div>
                )}
              </Labelled>
            </FieldSet>
          </FieldGroup>
        </div>
        <SheetFooter className="border-t">
          <Button onClick={() => onOpenChange(false)}>Done</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
