"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { useSupabase } from "@/components/SupabaseProvider";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { useToast } from "@/components/Toast";
import { Icon } from "@/components/ui/Icon";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

function arrayBufferToBase64(buffer: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)));
}

const DEFAULT_RADIUS_KM = 5;

type CrawlRun = {
  id: number;
  status: string;
  fetched: number;
  inserted: number;
  duplicates: number;
  errors: number;
  started_at: string;
  finished_at: string | null;
  source: string;
  source_key: string | null;
};

export default function SettingsPage() {
  const { user, loading: authLoading, signOut, updatePassword } = useAuth();
  const supabase = useSupabase();
  const { addToast } = useToast();
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [telegramConnected, setTelegramConnected] = useState(false);
  const [telegramBotToken, setTelegramBotToken] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [radiusKm, setRadiusKm] = useState(DEFAULT_RADIUS_KM);
  const [telegramUsername, setTelegramUsername] = useState("");
  const [telegramBindCode, setTelegramBindCode] = useState("");
  const [telegramVerified, setTelegramVerified] = useState(false);
  const [telegramWebhook, setTelegramWebhook] = useState<{ url?: string | null; pending?: number; last_error?: string | null } | null>(null);
  const [parserRuns, setParserRuns] = useState<CrawlRun[]>([]);

  const loadUser = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      const { data: sub } = await supabase
        .from("push_subscriptions")
        .select("endpoint")
        .eq("user_id", user.id)
        .single();
      setPushEnabled(!!sub);

      const { data: settings } = await supabase.functions.invoke("telegram_config", {
        body: { action: "get" },
      });
      if (settings?.connected) {
        setTelegramConnected(true);
        setTelegramChatId(settings.chat_id || "");
        setTelegramUsername(settings.bot_username || "");
        setTelegramWebhook(settings.webhook || null);
      }

      const { data: runsData } = await supabase
        .from("crawl_runs")
        .select("id, status, fetched, inserted, duplicates, errors, started_at, finished_at, source, source_key")
        .order("started_at", { ascending: false })
        .limit(10);
      setParserRuns((runsData || []) as CrawlRun[]);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [user, supabase]);

  const checkPushSupport = useCallback(() => {
    const supported = "serviceWorker" in navigator && "PushManager" in window;
    setPushSupported(supported);
    if (supported && user) {
      navigator.serviceWorker.ready.then((reg) => {
        reg.pushManager.getSubscription().then((sub) => setPushEnabled(!!sub));
      });
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) {
      loadUser();
      checkPushSupport();
    }
  }, [authLoading, loadUser, checkPushSupport]);

  // Load persisted filter settings
  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedRadius = localStorage.getItem("ysf_radius_km");
      if (savedRadius) setRadiusKm(parseInt(savedRadius, 10));
    }
  }, []);

  const saveRadius = useCallback((newRadiusKm: number) => {
    setRadiusKm(newRadiusKm);
    localStorage.setItem("ysf_radius_km", String(newRadiusKm));
  }, []);

  const togglePush = useCallback(async () => {
    if (!pushSupported) return addToast("Push-уведомления не поддерживаются в этом браузере", "error");
    if (!user) return addToast("Войдите в аккаунт", "error");

    try {
      if (pushEnabled) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await sub.unsubscribe();
          await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
        }
        setPushEnabled(false);
        addToast("Push-уведомления отключены", "success");
      } else {
        const reg = await navigator.serviceWorker.ready;
        const vapidPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        if (!vapidPublic) return addToast("VAPID ключ не настроен", "error");
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublic),
        });
        await supabase.from("push_subscriptions").upsert({
          endpoint: sub.endpoint,
          keys: { p256dh: arrayBufferToBase64(sub.getKey("p256dh")!), auth: arrayBufferToBase64(sub.getKey("auth")!) },
          user_id: user.id,
        });
        setPushEnabled(true);
        addToast("Push-уведомления включены", "success");
      }
    } catch (e) {
      console.error(e);
      addToast("Ошибка при изменении push-подписки", "error");
    }
  }, [pushSupported, pushEnabled, user, supabase, addToast]);

  const saveTelegram = useCallback(async () => {
    if (!telegramBotToken || !telegramChatId) return addToast("Заполните оба поля", "error");
    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke("telegram_config", {
        body: { bot_token: telegramBotToken, chat_id: telegramChatId },
      });
      if (error) throw error;
      setTelegramConnected(true);
      setTelegramUsername(data?.bot_username || "");
      setTelegramWebhook(data?.webhook || null);
      addToast(
        data?.webhook_error ? `Бот сохранён, webhook: ${data.webhook_error}` : "Telegram-бот сохранён",
        data?.webhook_error ? "error" : "success"
      );
    } catch (e) {
      console.error(e);
      addToast("Ошибка сохранения", "error");
    } finally {
      setSaving(false);
    }
  }, [telegramBotToken, telegramChatId, supabase, addToast]);

  const testTelegram = useCallback(async () => {
    try {
      const { data, error } = await supabase.functions.invoke("telegram_test", {
        body: telegramConnected ? {} : { bot_token: telegramBotToken, chat_id: telegramChatId },
      });
      if (error) throw error;
      addToast(data?.message || "Тестовое сообщение отправлено", "success");
    } catch (e) {
      console.error(e);
      addToast("Ошибка отправки теста", "error");
    }
  }, [telegramConnected, telegramBotToken, telegramChatId, supabase, addToast]);

  const disconnectTelegram = useCallback(async () => {
    try {
      const { error } = await supabase.functions.invoke("telegram_config", {
        body: { action: "disconnect" },
      });
      if (error) throw error;
      setTelegramConnected(false);
      setTelegramBotToken("");
      setTelegramChatId("");
      addToast("Telegram-бот отключён", "success");
    } catch (e) {
      console.error(e);
      addToast("Ошибка отключения", "error");
    }
  }, [supabase, addToast]);

  const setupWebhook = useCallback(async () => {
    try {
      const { data, error } = await supabase.functions.invoke("telegram_config", {
        body: { action: "setup_webhook" },
      });
      if (error) throw error;
      setTelegramWebhook(data?.webhook || null);
      addToast("Webhook обновлён", "success");
    } catch (e) {
      addToast(e instanceof Error ? e.message : "Не удалось обновить webhook", "error");
    }
  }, [supabase, addToast]);

  const sendDigest = useCallback(async () => {
    try {
      const { error } = await supabase.functions.invoke("telegram_config", { body: { action: "digest" } });
      if (error) throw error;
      addToast("Дайджест отправлен в Telegram", "success");
    } catch (e) {
      addToast(e instanceof Error ? e.message : "Не удалось отправить дайджест", "error");
    }
  }, [supabase, addToast]);

  if (authLoading || loading) {
    return (
      <main className="flex-1 px-4 pt-4 pb-20 max-w-3xl mx-auto flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-brand border-t-transparent" />
      </main>
    );
  }

  return (
    <main className="flex-1 px-4 pt-4 pb-20 max-w-3xl mx-auto space-y-6">
      <h1 className="text-xl font-semibold">Настройки</h1>

      <Card>
        <CardContent className="space-y-4 p-4">
          <h2 className="font-medium">Уведомления</h2>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Push-уведомления</p>
              <p className="text-sm text-muted-foreground">Получать уведомления о новых заявках</p>
            </div>
            <Button
              variant={pushEnabled ? "primary" : "secondary"}
              onClick={togglePush}
              disabled={!pushSupported}
            >
              {pushEnabled ? "Включено" : pushSupported ? "Включить" : "Недоступно"}
            </Button>
          </div>
          {!pushSupported && (
            <p className="text-xs text-muted-foreground">Ваш браузер не поддерживает Push API. Установите приложение на главный экран.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-medium">Telegram-бот</h2>
              <p className="text-sm text-muted-foreground">
                Алерты, дайджест и управление источниками из Telegram.
              </p>
            </div>
            <span
              className={
                telegramConnected
                  ? "inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-600"
                  : "rounded-md bg-muted/10 px-2 py-1 text-[11px] text-muted-foreground"
              }
            >
              <Icon name={telegramConnected ? "check" : "x"} size={12} />
              {telegramConnected ? "подключён" : "не подключён"}
            </span>
          </div>

          {!telegramConnected ? (
            <div className="space-y-3">
              <div>
                <Label htmlFor="botToken">Bot Token (от @BotFather)</Label>
                <Input id="botToken" type="password" placeholder="123456:ABC-DEF..." value={telegramBotToken} onChange={(e) => setTelegramBotToken(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="chatId">Chat ID (ваш ID или ID канала)</Label>
                <Input id="chatId" placeholder="123456789 или @channel" value={telegramChatId} onChange={(e) => setTelegramChatId(e.target.value)} />
              </div>
              <p className="text-xs text-muted-foreground">
                При сохранении бот проверяется через Telegram API и webhook ставится автоматически.
              </p>
              <Button onClick={saveTelegram} disabled={!telegramBotToken || !telegramChatId || saving}>
                {saving ? "Проверка и сохранение..." : "Сохранить и подключить"}
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-1 text-sm sm:grid-cols-2">
                <p>Бот: <code className="text-xs">{telegramUsername ? `@${telegramUsername}` : "настроен"}</code></p>
                <p>Chat ID: <code className="text-xs">{telegramChatId}</code></p>
                <p className="sm:col-span-2">
                  Webhook:{" "}
                  {telegramWebhook?.url ? (
                    <span className="text-emerald-600">активен</span>
                  ) : (
                    <span className="text-amber-600">не установлен</span>
                  )}
                  {telegramWebhook?.last_error ? ` · ${telegramWebhook.last_error}` : ""}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                Откройте {telegramUsername ? `@${telegramUsername}` : "бота"} в Telegram и нажмите Start, чтобы бот мог писать вам и принимать команды.
              </p>
              {!telegramVerified && telegramBindCode && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
                  <p className="font-medium text-amber-700 dark:text-amber-300">Чат ещё не привязан</p>
                  <p className="mt-1 text-muted-foreground">Отправьте боту:</p>
                  <code className="mt-1 block text-sm font-semibold">/start {telegramBindCode}</code>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={testTelegram}>Тест</Button>
                <Button variant="secondary" size="sm" onClick={setupWebhook}>Обновить webhook</Button>
                <Button variant="secondary" size="sm" onClick={sendDigest}>Дайджест</Button>
                <Button variant="destructive" size="sm" onClick={disconnectTelegram}>Отключить</Button>
              </div>
              <div className="rounded-xl border border-border bg-muted/10 p-3 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">Команды бота</p>
                <p className="mt-1 font-mono leading-6">
                  /status · /stats · /top · /digest · /cities · /categories · /chats · /addchat · /pause · /resume
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-medium">Источники сбора спроса</h2>
              <p className="text-sm text-muted-foreground">
                Управление адаптерами: Telegram Userbot, Kwork, FL.ru, Habr Freelance, Weblancer, Freelancehunt, hh.ru API.
              </p>
            </div>
            <Link
              href="/sources"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-medium transition-colors hover:bg-muted/50"
            >
              <Icon name="database" size={16} />
              Открыть источники
            </Link>
          </div>
          <div className="rounded-xl border border-border bg-muted/10 p-3 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">Доступные источники</p>
            <p className="mt-1 font-mono leading-6">
              Telegram (userbot) · Kwork · FL.ru · Habr Freelance · Weblancer · Freelancehunt · hh.ru API
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Настройте включение/отключение, запрос запусков и просмотр здоровья на странице «Источники».
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-4">
          <h2 className="font-medium">История запусков парсеров</h2>
          {parserRuns.length === 0 ? (
            <p className="text-xs text-muted-foreground">Запусков пока нет.</p>
          ) : (
            <div className="space-y-1 text-xs">
              {parserRuns.slice(0, 8).map((run) => (
                <div key={run.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span className={run.status === "ok" ? "text-emerald-600" : run.status === "running" ? "text-brand" : "text-destructive"}>
                    {run.status === "running" ? "Выполняется" : run.status === "ok" ? "Успешно" : "Ошибка"}
                  </span>
                  <span className="font-medium text-foreground">{run.source_key || run.source}</span>
                  <span className="text-muted-foreground">
                    найдено {run.fetched} · новых {run.inserted} · дублей {run.duplicates} · ошибок {run.errors}
                  </span>
                </div>
              ))}
            </div>
          )}
          <p className="mt-2 text-[11px] text-muted-foreground">
            Оркестратор запускается каждые 5 минут; классификатор — каждые 15 минут.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-4">
          <h2 className="font-medium">Фильтры по умолчанию</h2>
          <div>
            <Label>Радиус «Рядом» (км)</Label>
            <Input
              type="number"
              value={radiusKm}
              onChange={(e) => saveRadius(parseInt(e.target.value) || DEFAULT_RADIUS_KM)}
              className="w-24"
              min="1"
              max="100"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Push-уведомления не отправляются с 22:00 до 08:00 (Asia/Bishkek).
          </p>
        </CardContent>
      </Card>

      {user && (
        <Card>
          <CardContent className="space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-medium">Аккаунт</h2>
                <p className="text-sm text-muted-foreground">Email: {user.email || "не указан"}</p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => signOut()}>
                Выйти
              </Button>
            </div>
            <div className="border-t border-border pt-4">
              <h3 className="text-sm font-medium">Сменить пароль</h3>
              <PasswordChangeForm updatePassword={updatePassword} addToast={addToast} />
            </div>
          </CardContent>
        </Card>
      )}
    </main>
  );
}

function PasswordChangeForm({
  updatePassword,
  addToast,
}: {
  updatePassword: (password: string) => Promise<void>;
  addToast: (message: string, variant?: "success" | "error") => void;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 8) {
      addToast("Пароль должен быть не короче 8 символов", "error");
      return;
    }
    if (password !== confirm) {
      addToast("Пароли не совпадают", "error");
      return;
    }
    setLoading(true);
    try {
      await updatePassword(password);
      setPassword("");
      setConfirm("");
      addToast("Пароль обновлён", "success");
    } catch (e) {
      addToast(e instanceof Error ? e.message : "Не удалось обновить пароль", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-2 space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <Input
          type="password"
          autoComplete="new-password"
          placeholder="Новый пароль"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
        />
        <Input
          type="password"
          autoComplete="new-password"
          placeholder="Повторите пароль"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
          minLength={8}
        />
      </div>
      <Button type="submit" size="sm" disabled={loading}>
        {loading ? "Сохранение..." : "Обновить пароль"}
      </Button>
    </form>
  );
}