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
      }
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
      const { error } = await supabase.functions.invoke("telegram_config", {
        body: { bot_token: telegramBotToken, chat_id: telegramChatId },
      });
      if (error) throw error;
      setTelegramConnected(true);
      addToast("Telegram-бот сохранён", "success");
    } catch (e) {
      console.error(e);
      addToast("Ошибка сохранения", "error");
    } finally {
      setSaving(false);
    }
  }, [telegramBotToken, telegramChatId, supabase, addToast]);

  const testTelegram = useCallback(async () => {
    try {
      // When connected, call without body to use stored config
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
        body: { bot_token: null, chat_id: null },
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
          <h2 className="font-medium">Telegram-бот</h2>
          <p className="text-sm text-muted-foreground">
            Подключите своего Telegram-бота для получения заявок прямо в чат.
            Токен хранится на сервере и не попадает в браузер.
          </p>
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
              <div className="flex gap-2">
                <Button onClick={saveTelegram} disabled={!telegramBotToken || !telegramChatId || saving}>
                  {saving ? "Сохранение..." : "Сохранить"}
                </Button>
                <Button variant="secondary" onClick={testTelegram} disabled={!telegramBotToken || !telegramChatId}>
                  Тест
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm">Подключено: <code className="text-xs">{telegramChatId}</code></p>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={testTelegram}>Тест</Button>
                <Button variant="destructive" onClick={disconnectTelegram}>Отключить</Button>
              </div>
            </div>
          )}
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