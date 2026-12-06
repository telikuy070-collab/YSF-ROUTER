"use client";

import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Icon } from "@/components/ui/Icon";
import { BrandMark } from "@/components/BrandMark";

export function LoginPanel() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await signIn(email.trim());
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось отправить ссылку");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardContent className="p-6">
          <div className="mb-6 flex items-center gap-3">
            <BrandMark size={44} />
            <div>
              <h1 className="text-lg font-semibold">YSF Router</h1>
              <p className="text-sm text-muted-foreground">Вход в центр спроса</p>
            </div>
          </div>

          {sent ? (
            <div className="rounded-xl border border-border bg-muted/10 p-4 text-sm">
              Ссылка для входа отправлена на <span className="font-medium">{email}</span>. Откройте её в этом
              браузере.
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <Label htmlFor="lead-email">Email</Label>
                <Input
                  id="lead-email"
                  type="email"
                  autoComplete="email"
                  placeholder="owner@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Отправка..." : "Получить ссылку"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
