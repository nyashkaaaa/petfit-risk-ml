"""PetFit website, Streamlit version (for comparison with the React site in app/web).

Uses the same FastAPI backend, so the model, portions and feeder are identical.
Run in two terminals:
    uvicorn app.api:app
    streamlit run app/streamlit_app.py
"""
from __future__ import annotations

import os
import uuid
from datetime import datetime

import altair as alt
import pandas as pd
import requests
import streamlit as st

API = os.environ.get("PETFIT_API", "http://127.0.0.1:8000")
RISK, SAFE, SAND, INK = "#8b1c2c", "#6c7342", "#f8eee7", "#2b1416"  # pomegranate, olive leaf

st.set_page_config(page_title="PetFit: риск ожирения у кошки", page_icon="🐈", layout="centered")


# ---------- API ----------
def call(path: str, body: dict | None = None, method: str | None = None):
    try:
        r = requests.request(method or ("GET" if body is None else "POST"), f"{API}{path}", json=body, timeout=10)
        r.raise_for_status()
        return r.json()
    except requests.RequestException as e:
        st.error(f"API не отвечает ({e.__class__.__name__}). Запустите `uvicorn app.api:app` и обновите страницу.")
        st.stop()


@st.cache_data(ttl=600)
def foods() -> list[dict]:
    return call("/api/foods")


# ---------- options (same as the React survey) ----------
FREQ = {"never": "Никогда", "rarely": "Редко", "sometimes": "Иногда", "often": "Часто"}
ADVICE = {
    "beg.food": "Кормите по расписанию, а не по просьбе. Когда кошка знает время еды, она просит реже.",
    "give.in.beg": "Вместо еды в ответ на просьбу попробуйте игру или ласку: внимание кошке часто важнее корма.",
    "rt.chubby": "Пухлость у кошек связана с диабетом и болезнями суставов. Проверьте фигуру по шкале BCS у ветеринара.",
    "feeding.frq": "Уберите постоянно полную миску: отмеряйте дневную порцию и делите её на 2–4 кормления.",
    "diet_type": "Сухой корм в 5 раз калорийнее влажного на грамм. Отмеряйте его весами, а не на глаз.",
    "frq.snack": "Лакомства считаются в дневную норму. Держите их в пределах 10% калорий.",
    "frq.humanfood": "Еда со стола добавляет калории и соль. Лучше отказаться от неё совсем.",
    "frq.play": "10–15 минут активной игры 2 раза в день заметно увеличивают расход энергии.",
    "indoor": "Домашним кошкам нужны полки, когтеточки и игрушки-кормушки, чтобы больше двигаться.",
    "neuter.status": "После стерилизации кошке нужно примерно на 20–30% меньше калорий. Пересчитайте порцию ниже.",
}


def r(x: float) -> int:
    """Round half up, like Math.round in the React site (Python's round() rounds 44.5 to 44)."""
    return int(x + 0.5)


def pills(label: str, options: dict, key: str):
    return st.pills(label, list(options), format_func=options.get, key=key, selection_mode="single")


# ---------- header ----------
st.title("Заметить лишний вес до того, как он появился")
st.markdown(
    "PetFit оценивает риск ожирения у кошки по ответам владельца, объясняет главные причины "
    "и рассчитывает дневную порцию из корма, который вы покупаете."
)
st.caption("Модель обучена на опросе 1 390 владельцев кошек. Порции считаются по 36 кормам из магазинов Казахстана.")

# ---------- survey ----------
with st.form("survey", border=False):
    with st.container(border=True):
        st.subheader("1. О кошке")
        c1, c2 = st.columns(2)
        age = c1.number_input("Возраст, лет", 0.0, 25.0, 4.0, 0.5)
        weight = c2.number_input("Вес, кг", 0.5, 12.0, 4.5, 0.1, help="Только для расчёта порции. Модель вес не видит.")
        sex = pills("Пол", {"female": "Кошка", "male": "Кот"}, "sex")
        neutered = pills("Стерилизована?", {True: "Да", False: "Нет"}, "neutered")
        breed = pills("Порода", {"mixed": "Беспородная", "purebred": "Породистая"}, "breed")

    with st.container(border=True):
        st.subheader("2. Кормление")
        diet = pills("Чем в основном кормите?", {"dry": "Сухой корм", "wet": "Влажный корм", "mixed": "Сухой и влажный", "other": "Другое"}, "diet")
        feeding = pills("Как часто кормите?", {"1": "1 раз в день", "2": "2 раза", "3+": "3 и больше", "free": "Миска всегда полная"}, "feeding")
        treats = pills("Даёте лакомства?", FREQ, "treats")
        human = pills("Даёте еду со своего стола?", FREQ, "human")

    with st.container(border=True):
        st.subheader("3. Поведение")
        begs = pills("Кошка выпрашивает еду?", FREQ, "begs")
        gives_in = pills("Если просит, вы обычно даёте?", {True: "Да", False: "Нет"}, "gives_in")
        play = pills("Как часто вы играете с кошкой?", {"daily": "Каждый день", "weekly": "Раз в неделю", "rarely": "Редко"}, "play")
        outdoor = pills("Кошка выходит на улицу?", {"indoor": "Только дома", "yard": "Во двор", "street": "Гуляет свободно"}, "outdoor")

    with st.container(border=True):
        st.subheader("4. О вас")
        source = pills("Откуда у вас кошка?", {"shelter": "Приют", "breeder": "Заводчик", "friends": "От знакомых",
                                               "street": "С улицы", "petshop": "Зоомагазин", "other": "Другое"}, "source")
        chubby = st.select_slider("Согласны ли вы: «пухлая кошка — счастливая кошка»?", options=[1, 2, 3, 4, 5], value=3,
                                  format_func=lambda v: {1: "1 · не согласен", 3: "3", 5: "5 · согласен"}.get(v, str(v)))

    submitted = st.form_submit_button("Узнать результат", type="primary", width="stretch")

if submitted:
    answers = dict(age_years=age, sex=sex, neutered=neutered, breed=breed, source=source, outdoor=outdoor,
                   diet_type=diet, feeding=feeding, treats=treats, human_food=human, begs=begs,
                   gives_in=gives_in, play=play, chubby_ok=chubby)
    missing = [k for k, v in answers.items() if v is None]
    if missing:
        st.warning(f"Ответьте на все вопросы: не хватает {len(missing)}.")
    else:
        st.session_state.answers = answers
        st.session_state.weight = weight
        st.session_state.pred = call("/api/predict", answers)

if "pred" not in st.session_state:
    st.stop()

# ---------- result ----------
pred, answers = st.session_state.pred, st.session_state.answers
p, base = pred["probability"], pred["baseline"]
color = RISK if pred["at_risk"] else SAFE

st.divider()
st.header("Привычки кошки повышают риск ожирения" if pred["at_risk"] else "Риск ожирения ниже среднего")

left, right = st.columns([2, 3], gap="large")
with left:
    donut = pd.DataFrame({"part": ["risk", "rest"], "value": [p, 1 - p]})
    chart = (
        alt.Chart(donut)
        .mark_arc(innerRadius=70, outerRadius=95, cornerRadius=6)
        .encode(theta="value:Q", color=alt.Color("part:N", scale=alt.Scale(domain=["risk", "rest"], range=[color, SAND]), legend=None),
                order=alt.Order("part:N", sort="descending"))
        .properties(height=220)
    )
    label = alt.Chart(pd.DataFrame({"t": [f"{round(p * 100)}%"]})).mark_text(fontSize=40, fontWeight=600, color=INK).encode(text="t:N")
    st.altair_chart(chart + label, width="stretch")
    st.metric("Оценка риска", f"{round(p * 100)}%", f"{round((p - base) * 100):+d} п.п. к среднему ({round(base * 100)}%)",
              delta_color="inverse")

with right:
    st.markdown("**Что влияет на оценку**")
    df = pd.DataFrame(pred["factors"])
    df = df[df["impact"].abs() > 0.01].head(7)
    df["name"] = df["label"] + " (" + df["value"] + ")"
    df["dir"] = df["impact"].map(lambda v: "повышает" if v > 0 else "снижает")
    # Label sits above its bar, so the chart keeps its full width on a phone.
    m = float(df["impact"].abs().max()) * 1.05 or 1.0
    df["left"] = -m
    scale = alt.Scale(domain=[-m, m])
    row = alt.Y("name:N", sort=None, axis=None)
    base = alt.Chart(df).encode(y=row)
    bars = base.mark_bar(cornerRadius=4, size=12, yOffset=3).encode(
        x=alt.X("impact:Q", scale=scale, title="← снижает   ·   повышает →",
                axis=alt.Axis(labels=False, ticks=False, grid=False, domain=False, titleColor=INK, titleFontWeight="normal")),
        color=alt.Color("dir:N", scale=alt.Scale(domain=["повышает", "снижает"], range=[RISK, SAFE]), legend=None),
        tooltip=["label", "value", alt.Tooltip("impact:Q", format="+.2f")],
    )
    names = base.mark_text(align="left", baseline="middle", dy=-13, fontSize=13, color=INK).encode(
        x=alt.X("left:Q", scale=scale), text="name:N")
    rule = alt.Chart(pd.DataFrame({"x": [0]})).mark_rule(color="#ecdcd3").encode(x=alt.X("x:Q", scale=scale))
    chart = (rule + bars + names).properties(height=alt.Step(46)).configure_view(stroke=None)
    st.altair_chart(chart, width="stretch")

tips = [f for f in pred["factors"] if f["impact"] > 0.005 and f["feature"] in ADVICE][:4]
if tips:
    st.subheader("Что можно изменить")
    for f in tips:
        st.markdown(f"- **{f['label']}.** {ADVICE[f['feature']]}")

# ---------- portion ----------
st.divider()
st.subheader("Сколько давать в день")
form = st.segmented_control("Тип корма", ["dry", "wet"], format_func={"dry": "Сухой", "wet": "Влажный"}.get,
                            default="wet" if answers["diet_type"] == "wet" else "dry")
options = [f for f in foods() if f["form"] == (form or "dry")]
food = st.selectbox("Корм", options, index=None, placeholder="Выберите корм, который покупаете",
                    format_func=lambda f: f"{f['brand']} · {f['product']} · {r(f['kcal_per_100g'])} ккал/100 г")
meals = st.segmented_control("Кормлений в день", [1, 2, 3, 4], default=3)

if food:
    portion = call("/api/portion", dict(weight_kg=st.session_state.weight, age_years=answers["age_years"],
                                        neutered=answers["neutered"], at_risk=pred["at_risk"],
                                        food_id=food["food_id"], meals=meals or 3))
    c1, c2, c3 = st.columns(3)
    c1.metric("В день", f"{portion['grams_per_day']:.0f} г")
    c2.metric("Энергия", f"{portion['kcal_per_day']:.0f} ккал")
    c3.metric("На кормление", f"{portion['meals'][0]['grams']:.1f} г")
    st.info(f"Коэффициент {portion['factor']}: {portion['factor_note']}. Норму стоит согласовать с ветеринаром.")
    if food["form"] == "dry" and food["carb_pct_me"] > 38:
        st.warning(f"В этом корме {r(food['carb_pct_me'])}% энергии из углеводов, это выше среднего для сухих кормов (33%).")

    st.markdown("**Расписание кормушки**")
    st.dataframe(pd.DataFrame(portion["meals"]).rename(columns={"time": "Время", "grams": "Граммы"}),
                 hide_index=True, width="stretch")
    if food["form"] == "wet":
        st.info("Кормушка с бункером работает только с сухим кормом. Влажный давайте вручную по этому расписанию.")
    else:
        feeder = f"/api/feeder/{st.session_state.setdefault('feeder_id', uuid.uuid4().hex[:8])}"
        b1, b2, b3 = st.columns(3)
        if b1.button("Отправить в кормушку", type="primary", width="stretch"):
            offset = round(datetime.now().astimezone().utcoffset().total_seconds() / 60)
            call(f"{feeder}/schedule", dict(food_id=food["food_id"], meals=portion["meals"], utc_offset_min=offset), "PUT")
        if b2.button("Выдать следующую сейчас", width="stretch"):
            call(f"{feeder}/command", dict(type="feed_now"))
        if b3.button("Засыпать корм", width="stretch"):
            call(f"{feeder}/command", dict(type="refill"))
        state = call(feeder)
        if state["schedule"]:
            device = state["device"]
            daily = sum(m["grams"] for m in state["schedule"]["meals"])
            if state["schedule"]["food_id"] != food["food_id"] or state["schedule"]["meals"] != portion["meals"]:
                st.warning("Порция изменилась, в кормушке ещё старое расписание.")
            d1, d2, d3 = st.columns(3)
            d1.metric("Корм в бункере", f"{device['hopper_g']:.0f} г")
            d2.metric("Выдано сегодня", f"{device['given_today_g']:.1f} / {daily:.1f} г")
            d3.metric("Следующая порция", device["next_meal"]["at"][11:16] if device["next_meal"] else "–")
            if device["low"]:
                st.warning("Корм заканчивается, пора засыпать.")
            names = {"schedule": "получено расписание", "dispensed": "выдано", "refill": "бункер заполнен",
                     "low": "корма мало, осталось", "empty": "бункер пуст", "limit": "отказ, дневная норма уже выдана:"}
            for e in state["events"][:5]:
                grams = f" {e['grams']:g} г" if e["type"] in ("dispensed", "low", "limit") else ""
                st.caption(f"{e['at'][11:16]} · {names[e['type']]}{grams}")

st.caption(f"Модель: {pred['model_version']}. Не заменяет консультацию ветеринара.")
