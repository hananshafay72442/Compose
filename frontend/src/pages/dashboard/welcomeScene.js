export function welcomeScene(now, timeZone) {
    const formatter = new Intl.DateTimeFormat('en', {
        timeZone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23',
    });
    const { year, month, day, hour } = Object.fromEntries(
        formatter.formatToParts(now).map(({ type, value }) => [type, value]),
    );

    const localHour = Number(hour);
    let period = 'night';
    if (localHour >= 5 && localHour < 12) period = 'morning';
    else if (localHour >= 12 && localHour < 17) period = 'afternoon';
    else if (localHour >= 17 && localHour < 21) period = 'evening';

    // Number calendar days so the second scene still rotates at month and year boundaries.
    const calendarDay = Date.UTC(Number(year), Number(month) - 1, Number(day)) / 86_400_000;
    return { period, alternate: calendarDay % 2 !== 0 };
}
