(() => {
  "use strict";
  const config = window.SANTA_CONFIG;
  const el = id => document.getElementById(id);
  const form = el("draw-form"), input = el("name-input"), submit = el("draw-btn");
  const draw = el("draw-view"), reveal = el("reveal-view"), final = el("final-view");
  const message = el("form-message"), recipient = el("recipient-name"), hide = el("hide-btn");
  const count = el("remaining-count"), progress = el("progress-bar"), notice = el("storage-message");
  const reset = el("reset-btn"), dialog = el("reset-dialog"), code = el("reset-code");
  const confirm = el("reset-confirm"), cancel = el("reset-cancel"), resetError = el("reset-error");
  const help = el("invite-help");
  let state, pending, timer, request;
  let invite;
  let busy = false;

  function readInvite() {
    const key = new URLSearchParams(location.hash.slice(1)).get("invite");
    if (key === null) return;
    history.replaceState(null, "", location.pathname + location.search);
    invite = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(key) ? key : null;
    pending = null;
    input.value = recipient.textContent = "";
    clearError();
    if (state) render();
  }
  function controls() {
    help.hidden = !!invite;
    form.hidden = !invite;
    input.disabled = submit.disabled = busy || !state || draw.hidden || !invite;
    reset.disabled = busy || !state;
    confirm.disabled = cancel.disabled = code.disabled = busy;
  }
  function showNotice(text) {
    notice.textContent = text;
    notice.hidden = !text;
  }
  function clearError() {
    input.removeAttribute("aria-invalid");
    message.textContent = "";
  }
  function closeDialog() {
    if (dialog.open) dialog.close();
    code.value = resetError.textContent = "";
  }
  function render() {
    const complete = state.remaining === 0 && !pending;
    reveal.hidden = !recipient.textContent;
    final.hidden = !reveal.hidden || !complete;
    draw.hidden = !reveal.hidden || complete;
    const label = "Осталось игроков: " + state.remaining + "/" + state.total;
    if (count.textContent !== label) count.textContent = label;
    progress.max = state.total;
    progress.value = state.total - state.remaining;
    progress.setAttribute("aria-valuetext", "Жребий вытянули: " + progress.value + " из " + state.total);
    controls();
  }
  function focusForm() {
    (final.hidden ? (invite ? input : help.querySelector("a")) : final.querySelector("h2")).focus({preventScroll:true});
  }

  async function rpc(body, signal) {
    const res = await fetch(config.url.replace(/\/$/, "") + "/rest/v1/rpc/santa_play", {
      method:"POST", cache:"no-store", signal,
      headers:{"Content-Type":"application/json", apikey:config.publishableKey},
      body:JSON.stringify(body)
    });
    if (!res.ok) throw Error("HTTP " + res.status);
    const data = await res.json();
    if (!data?.round || data.total !== 9 || !Number.isInteger(data.remaining) ||
        data.remaining < 0 || data.remaining > data.total) throw Error("Invalid response");
    return data;
  }

  async function sync(body = {p_round:null}) {
    const drawing = body.p_name !== undefined;
    const resetting = body.p_reset !== undefined;
    if (busy || (document.hidden && !drawing && !resetting)) return;
    clearTimeout(timer);
    // Новый ход отменяет старый опрос, чтобы счётчик не откатился назад.
    request?.abort();
    const controller = request = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    busy = drawing || resetting;
    controls();
    if (drawing) message.textContent = "Открываем карточку…";
    if (resetting) resetError.textContent = "Начинаем новый круг…";
    try {
      const data = await rpc(body, controller.signal);
      if (controller !== request) return;
      const changed = state && state.round !== data.round;
      state = {round:data.round, total:data.total, remaining:data.remaining};
      showNotice("");
      if (changed || data.error === "changed") {
        closeDialog();
        recipient.textContent = input.value = "";
        pending = invite = null;
        clearError();
        if (!resetting || data.error) showNotice("Начался новый круг. Откройте новую ссылку от организатора.");
      } else if (resetting && data.error) {
        resetError.textContent = "Проверьте код организатора.";
        code.value = "";
      } else if (drawing) {
        pending = null;
        clearError();
        input.value = "";
        if (data.recipient) {
          invite = null;
          recipient.textContent = data.recipient;
        } else {
          message.textContent = data.error === "used" ? "Вы уже открывали карточку." : "Проверьте имя и личную ссылку от организатора.";
          input.setAttribute("aria-invalid","true");
        }
      }
      busy = false;
      render();
      if (dialog.open && resetting) code.focus();
      else if (drawing && !reveal.hidden) hide.focus({preventScroll:true});
      else if (drawing || resetting) focusForm();
    } catch {
      if (controller !== request) return;
      if (drawing) message.textContent = "Нет ответа. Попробуйте ещё раз с тем же именем.";
      if (resetting) resetError.textContent = "Нет ответа. Проверьте соединение.";
      if (!state) count.textContent = "Счётчик недоступен";
      showNotice("Не удалось обновить счётчик. Пробуем подключиться снова.");
    } finally {
      clearTimeout(timeout);
      if (controller === request) {
        busy = false;
        request = null;
        controls();
        timer = setTimeout(() => sync(), 3000);
      }
    }
  }

  readInvite();
  window.addEventListener("hashchange", () => {
    if (location.hash.startsWith("#invite=")) location.reload();
  });
  controls();
  progress.removeAttribute("value");
  if (!config?.url || !config.publishableKey?.startsWith("sb_publishable_")) {
    count.textContent = "Счётчик недоступен";
    showNotice("Жеребьёвка ещё не подключена. Организатору нужно заполнить config.js.");
    return;
  }
  el("organizer").hidden = false;
  input.addEventListener("input", clearError);
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (submit.disabled || !invite) return;
    const name = input.value.trim().toLowerCase().replace(/ё/g,"е");
    if (!name) {
      message.textContent = "Введите своё имя.";
      input.setAttribute("aria-invalid","true");
      input.focus();
      return;
    }
    if (pending?.p_name !== name) pending = {p_round:state.round, p_name:name, p_ticket:crypto.randomUUID(), p_invite:invite};
    void sync(pending);
  });
  hide.addEventListener("click", () => {
    recipient.textContent = "";
    render();
    focusForm();
  });
  reset.addEventListener("click", () => {
    dialog.showModal();
    code.focus();
  });
  cancel.addEventListener("click", closeDialog);
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    if (!busy) closeDialog();
  });
  confirm.addEventListener("click", () => {
    if (!code.value.trim()) {
      resetError.textContent = "Введите код организатора.";
      code.focus();
      return;
    }
    void sync({p_round:state.round, p_reset:code.value.trim()});
  });
  code.addEventListener("keydown", event => {
    if (event.key === "Enter") confirm.click();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void sync();
  });
  window.addEventListener("pagehide", () => {
    clearTimeout(timer);
    request?.abort();
    request = pending = invite = null;
    busy = false;
    closeDialog();
    clearError();
    recipient.textContent = input.value = "";
    reveal.hidden = true;
  });
  window.addEventListener("pageshow", event => { if (event.persisted) void sync(); });
  void sync();
})();
