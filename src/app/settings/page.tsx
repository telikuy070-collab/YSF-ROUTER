"use client";

import { useState, useEffect } from "react";
import { useSupabase } from "@/components/SupabaseProvider";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Separator } from "@/components/ui/Separator";
import { Switch } from "@/components/ui/Switch";
import { Label } from "@/components/ui/Label";

export default function SettingsPage() {
  const supabase = useSupabase();
  const [user, setUser] = useState<any>(null);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [telegramConnected, setTelegramConnected] = useState(false);
  const [telegramBotToken, setTelegramBotToken] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadUser();
    checkPushSupport();
  }, []);

  async function loadUser() {
    const { data: { user } } = await supabase.auth.getUser();
    setUser(user);
    if (user) {
      const { data: sub } = await supabase
        .from("push_subscriptions")
        .select("endpoint")
        .eq("user_id", user.id)
        .single();
      setPushEnabled(!!sub);

      const tgData = localStorage.getItem("ysf_telegram");
      if (tgData) {
        const parsed = JSON.parse(tgData);
        setTelegramConnected(true);
        setTelegramBotToken(parsed.botToken || "");
        setTelegramChatId(parsed.chatId || "");
      }
    }
    setLoading(false);
  }

  function checkPushSupport() {
    const supported = "serviceWorker" in navigator && "PushManager" in window;
    setPushSupported(supported);
    if (supported) {
      navigator.serviceWorker.ready.then((reg) => {
        reg.pushManager.getSubscription().then((sub) => setPushEnabled(!!sub));
      });
    }
  }

  async function togglePush() {
    if (!pushSupported) return alert("Push-уведомления не поддерживаются в этом браузере");

    try {
      if (pushEnabled) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await sub.unsubscribe();
          await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
        }
        setPushEnabled(false);
      } else {
        const reg = await navigator.serviceWorker.ready;
        const vapidPublic = "BIDAGiqqF1by36v_NGHlyK6KpQpNMMg3uT84vf8FchCztJuMkjw2AHr2IuW1smJWT5n9V-opvcTRZCpT3GILxm0";
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublic),
        });
        await supabase.from("push_subscriptions").upsert({
          endpoint: sub.endpoint,
          keys: { p256dh: arrayBufferToBase64(sub.getKey("p256dh")!), auth: arrayBufferToBase64(sub.getKey("auth")!) },
          user_id: user?.id,
        });
        setPushEnabled(true);
      }
    } catch (e) {
      console.error(e);
      alert("Ошибка при изменении push-подписки");
    }
  }

  async function saveTelegram() {
    if (!telegramBotToken || !telegramChatId) return alert("Заполните оба поля");
    localStorage.setItem("ysf_telegram", JSON.stringify({ botToken: telegramBotToken, chatId: telegramChatId }));
    setTelegramConnected(true);
    alert("Telegram сохранён. В будущем здесь будет окно подключения бота.");
  }

  async function disconnectTelegram() {
    localStorage.removeItem("ysf_telegram");
    setTelegramConnected(false);
    setTelegramBotToken("");
    setTelegramChatId("");
  }

  function urlBase64ToUint8Array(base64String: string) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const rawData = atob(base64);
    return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
  }

  function arrayBufferToBase64(buffer: ArrayBuffer) {
    return btoa(String.fromCharCode(...new Uint8Array(buffer)));
  }

  if (loading) {
    return (
      <main className="flex-1 px-4 pt-4 pb-20 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-brand border-t-transparent" />
      </main>
    );
  }

  return (
    <main className="flex-1 px-4 pt-4 pb-20 space-y-6">
      <h1 className="text-xl font-semibold">Настройки</h1>

      {user ? (
        <>
          <Card>
            <CardContent className="space-y-4 p-4">
              <h2 className="font-medium">Уведомления</h2>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Push-уведомления</p>
                  <p className="text-sm text-muted">Получать уведомления о новых заявках</p>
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
                <p className="text-xs text-muted">Ваш браузер не поддерживает Push API. Установите приложение на главный экран.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-4 p-4">
              <h2 className="font-medium">{"Telegram‑бот"}</h2>
              <p className="text-sm text-muted">
                Подключите своего {"Telegram‑бота"} для получения заявок прямо в чат.
                Функция в разработке — сохраняем токен локально.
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
                  <Button onClick={saveTelegram} disabled={!telegramBotToken || !telegramChatId}>
                    Сохранить
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm">Подключено: <code className="text-xs">{telegramChatId}</code></p>
                  <Button variant="danger" onClick={disconnectTelegram}>
                    Отключить
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-4">
              <h2 className="font-medium">Фильтры по умолчанию</h2>
              <div>
                <Label>Радиус «Рядом» (км)</Label>
                <Input type="number" defaultValue="5" className="w-24" />
              </div>
              <div>
                <Label>Тихие часы</Label>
                <Input type="text" placeholder="22:00-08:00" className="w-36" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-4">
              <h2 className="font-medium">Аккаунт</h2>
              <p className="text-sm">Email: {user.email || "не указан"}</p>
              <Button variant="secondary" onClick={() => supabase.auth.signOut()}>
                Выйти
              </Button>
            </CardContent>
          </Card>
        </>
      ) : (
        <Card>
          <CardContent className="p-6 text-center">
            <p className="text-muted mb-4">Войдите, чтобы управлять настройками</p>
            <Button onClick={() => supabase.auth.signInWithOAuth({ provider: "email" as any })}>Войти</Button>
          </CardContent>
        </Card>
      )}
    </main>
  );
}