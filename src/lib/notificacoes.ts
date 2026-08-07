// Notificação do sistema para os lembretes. É um extra em cima do pop-up dentro do
// app: quando a pessoa deu permissão, o aviso também aparece fora da aba (com o app
// aberto em segundo plano ou instalado na tela de início).

export function notificacoesSuportadas(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function permissaoNotificacao(): NotificationPermission | 'indisponivel' {
  if (!notificacoesSuportadas()) return 'indisponivel';
  return Notification.permission;
}

export async function pedirPermissaoNotificacao(): Promise<NotificationPermission | 'indisponivel'> {
  if (!notificacoesSuportadas()) return 'indisponivel';
  if (Notification.permission !== 'default') return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function notificar(titulo: string, corpo: string, tag: string): void {
  if (!notificacoesSuportadas() || Notification.permission !== 'granted') return;
  try {
    // tag + renotify: o mesmo lembrete não empilha várias notificações na bandeja.
    new Notification(titulo, { body: corpo, tag, icon: '/icon-192.png', badge: '/icon-192.png' });
  } catch {
    // Alguns navegadores só permitem notificação via service worker — o pop-up
    // dentro do app continua funcionando de qualquer forma.
  }
}
