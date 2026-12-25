// The end of the course: windows, drawings and 3D, and then one big program, built in ten steps.
// Every step starts from a good version of the step before.
const J = "Windows, drawings and 3D", P = "The Project: Xoco Finance", c = String.raw;
const L = (part, id, title, text, code, answer, check, hint) => ({ part, id, title, text, code, answer, hint, ...check });
const intro = [
L(J, "window", "Your own window", c`${"`import ui`"} brings windows. You draw into a window from top to bottom, and ${"`next()`"} shows it and waits until somebody does something.

${"```"}xoco
import ui

function main() {
    val w = Window("My first window")
    w.heading("Good morning")
    w.text("This is a real window.")
    w.card("Lamps on", "3")
    w.button("Thanks")
    val event = w.next()
    println(event.button)
}
${"```"}

Press the small ▶ above to see it. Close the window, and the program ends.

**Your turn:** finish ${"`show`"}. It draws a heading ${"`Hi, Ada!`"} with the name that it gets, a card ${"`Points`"} with the points, and a button ${"`Play`"}. Run shows your window, and Check looks at what is in it.`,
c`import ui

function show(w: Window, name: String, points: Int) {
    w.heading("Hi!")
}

function main() {
    val w = Window("Game")
    show(w, "Ada", 12)
    val _ = w.next()
}
`, c`import ui

function show(w: Window, name: String, points: Int) {
    w.heading("Hi, $name!")
    w.card("Points", "$points")
    w.button("Play")
}

function main() {
    val w = Window("Game")
    show(w, "Ada", 12)
    val _ = w.next()
}
`, { tests: c`test "the heading" { val w = Window("t"); show(w, "Bo", 7); assert("Hi, Bo!" in w.page(), "there should be a heading: Hi, Bo!") }
test "the card" { val w = Window("t"); show(w, "Bo", 7); assert("Points: 7" in w.page(), "there should be a card with the name Points and the value 7") }
test "the button" { val w = Window("t"); show(w, "Bo", 7); assert("(Play)" in w.page(), "there should be a button with the name Play") }` }, "`w.card(\"Points\", \"$points\")` makes the card. A card wants text, so the number goes into quotes with a `$`."),

L(J, "press", "Press a button", c`A window lives in a loop: draw, wait, look what happened, and draw again.

${"```"}xoco
import ui

function main() {
    val w = Window("Light")
    var on = false
    while (true) {
        w.clear()
        w.text(on ? "It is bright." : "It is dark.")
        w.button("Switch")
        val e = w.next()
        if (e.isClosed()) break
        if (e.pressed("Switch")) on = !on
    }
}
${"```"}

${"`clear()`"} makes the window empty, or everything would be there twice. ${"`isClosed()`"} is true when somebody closes the window: without that ${"`break`"} the loop would never end.

**Your turn:** ${"`count`"} counts up with ${"`More`"} and down with ${"`Less`"}, and gives back the number when the window is closed.`,
c`import ui

function count(w: Window): Int {
    var n = 0
    while (true) {
        w.clear()
        w.card("Count", "$n")
        w.row {
            w.button("More")
            w.button("Less")
        }
        val e = w.next()
        if (e.isClosed()) return n
        // what was pressed?
    }
}

function main() {
    println(count(Window("Counter")))
}
`, c`import ui

function count(w: Window): Int {
    var n = 0
    while (true) {
        w.clear()
        w.card("Count", "$n")
        w.row {
            w.button("More")
            w.button("Less")
        }
        val e = w.next()
        if (e.isClosed()) return n
        if (e.pressed("More")) n += 1
        if (e.pressed("Less")) n -= 1
    }
}

function main() {
    println(count(Window("Counter")))
}
`, { tests: c`test "up" { val w = Window("t"); w.press("More"); w.press("More"); assert(count(w) == 2, "pressing More twice should count to 2") }
test "down" { val w = Window("t"); w.press("More"); w.press("Less"); w.press("Less"); assert(count(w) == -1, "More, Less, Less should give -1") }` }, "`if (e.pressed(\"More\")) n += 1`, and the same for `Less`."),

L(J, "fields", "Fields to fill in", c`${"`field`"} is a line to type in. Every field has a name, and the event knows what is in it.

${"```"}xoco
import ui

function main() {
    val w = Window("Hello")
    w.field("who", "What is your name?")
    w.slider("age", "How old are you?", 1, 99, 10)
    w.check("tea", "I like tea")
    w.button("Ready")
    val e = w.next()
    println("$${"{"}e.text("who")} is $${"{"}e.text("age")}, tea: $${"{"}e.isOn("tea")}")
}
${"```"}

People type all kinds of things into a field. ${"`e.number(name)`"} gives ${"`null`"} when it is no number, and Xoco makes you think of that.

**Your turn:** ${"`Add`"} adds the number in the field ${"`amount`"} to the sum. When it is no number, show ${"`w.notice(\"That is no number.\")`"} and leave the sum alone. Give back the sum when the window is closed.`,
c`import ui

function sum(w: Window): Float {
    var sum = 0.0
    while (true) {
        w.clear()
        w.card("Sum", sum.format(2))
        w.field("amount", "How much?")
        w.button("Add")
        val e = w.next()
        if (e.isClosed()) return sum
        // add the number
    }
}

function main() {
    println(sum(Window("Adding")))
}
`, c`import ui

function sum(w: Window): Float {
    var sum = 0.0
    while (true) {
        w.clear()
        w.card("Sum", sum.format(2))
        w.field("amount", "How much?")
        w.button("Add")
        val e = w.next()
        if (e.isClosed()) return sum
        if (e.pressed("Add")) {
            val n = e.number("amount")
            if (n != null) sum += n else w.notice("That is no number.")
        }
    }
}

function main() {
    println(sum(Window("Adding")))
}
`, { tests: c`test "two numbers" { val w = Window("t"); w.press("Add", ["amount": "2.5"]); w.press("Add", ["amount": "4"]); assert(sum(w) == 6.5, "2.5 and 4 should give 6.5") }
test "no number" { val w = Window("t"); w.press("Add", ["amount": "3"]); w.press("Add", ["amount": "lots"]); assert(sum(w) == 3.0, "lots is no number, so the sum should stay 3") }` }, "`val n = e.number(\"amount\")`, and then `if (n != null) sum += n else w.notice(...)`."),

L(J, "draw", "Draw a picture", c`A ${"`Canvas`"} is a sheet of paper. Every point has two numbers: ${"`x`"} counts to the right, ${"`y`"} counts **down**, and 0, 0 is the corner at the top left.

${"```"}xoco
import ui

function main() {
    val g = Canvas("Picture", 400, 300)
    while (g.frame()) {
        g.clear("skyblue")
        g.setColor("gold")
        g.fillCircle(330, 60, 35)
        g.setColor("green")
        g.fillRect(0, 240, 400, 60)
        g.setColor("black")
        g.drawText("Hello", 20, 40)
    }
}
${"```"}

${"`frame()`"} shows the picture and waits for the next one, 60 times each second. What comes later is painted on top.

**Your turn:** draw a house. The wall is a ${"`brown`"} rectangle at 100, 150 that is 200 wide and 120 high. The door is a ${"`black`"} rectangle at 180, 200, 40 wide and 70 high. The roof is a ${"`red`"} ${"`fillPolygon`"} with the corners 80, 150 and 320, 150 and 200, 60.`,
c`import ui

function house(g: Canvas) {
    g.setColor("brown")
}

function main() {
    val g = Canvas("House", 400, 300)
    while (g.frame()) {
        g.clear("skyblue")
        house(g)
    }
}
`, c`import ui

function house(g: Canvas) {
    g.setColor("brown")
    g.fillRect(100, 150, 200, 120)
    g.setColor("black")
    g.fillRect(180, 200, 40, 70)
    g.setColor("red")
    g.fillPolygon([80.0, 150.0, 320.0, 150.0, 200.0, 60.0])
}

function main() {
    val g = Canvas("House", 400, 300)
    while (g.frame()) {
        g.clear("skyblue")
        house(g)
    }
}
`, { tests: c`function drawn(): String { val g = Canvas("t", 400, 300); house(g); return g.drawing() }
test "the wall" { assert("setColor brown\nfillRect 100 150 200 120" in drawn(), "the wall should be brown, at 100, 150, and 200 by 120 big") }
test "the door" { assert("setColor black\nfillRect 180 200 40 70" in drawn(), "the door should be black, at 180, 200, and 40 by 70 big") }
test "the roof" { val d = drawn(); assert("setColor red\nfillPolygon" in d && "80 150" in d && "320 150" in d && "200 60" in d, "the roof should be red, with the corners 80, 150 and 320, 150 and 200, 60") }` }, "First `setColor`, then the form. A polygon gets a list with decimal numbers: `[80.0, 150.0, 320.0, ...]`."),

L(J, "game", "A game that moves", c`Moving is a trick: draw the picture 60 times a second, each time a little different.

${"```"}xoco
import ui

function main() {
    val g = Canvas("Move me", 400, 300)
    var x = 200.0
    while (g.frame()) {
        if (g.isDown("left")) x -= 4
        if (g.isDown("right")) x += 4
        g.clear("black")
        g.setColor("lime")
        g.fillCircle(x, 150, 15)
    }
}
${"```"}

${"`isDown`"} is true as long as a key is held down, and ${"`wasPressed`"} only once for each press. There are also ${"`mouseX()`"}, ${"`mouseY()`"}, ${"`clicked()`"} and ${"`beep()`"}.

**Your turn:** make the ball bounce. ${"`step()`"} moves it by ${"`dx`"} and ${"`dy`"}. When ${"`x`"} is below 0 or above 400, ${"`dx`"} turns around, and when ${"`y`"} is below 0 or above 300, ${"`dy`"} does.`,
c`import ui

class Ball(var x: Float, var y: Float, var dx: Float, var dy: Float) {
    mutate function step() {
        x += dx
        y += dy
    }
}

function main() {
    val g = Canvas("Bounce", 400, 300)
    var ball = Ball(50.0, 60.0, 5.0, 3.0)
    while (g.frame()) {
        ball.step()
        g.clear("#102030")
        g.setColor("orange")
        g.fillCircle(ball.x, ball.y, 12)
    }
}
`, c`import ui

class Ball(var x: Float, var y: Float, var dx: Float, var dy: Float) {
    mutate function step() {
        x += dx
        y += dy
        if (x < 0 || x > 400) dx = -dx
        if (y < 0 || y > 300) dy = -dy
    }
}

function main() {
    val g = Canvas("Bounce", 400, 300)
    var ball = Ball(50.0, 60.0, 5.0, 3.0)
    while (g.frame()) {
        ball.step()
        g.clear("#102030")
        g.setColor("orange")
        g.fillCircle(ball.x, ball.y, 12)
    }
}
`, { tests: c`test "it moves" { var b = Ball(10.0, 10.0, 5.0, 3.0); b.step(); assert(b.x == 15.0 && b.y == 13.0, "one step from 10, 10 with 5, 3 should lead to 15, 13") }
test "the sides" { var b = Ball(398.0, 10.0, 5.0, 3.0); b.step(); b.step(); assert(b.x == 398.0, "it should come back from the right side") }
test "top and bottom" { var b = Ball(10.0, 2.0, 5.0, -3.0); b.step(); b.step(); assert(b.y == 2.0, "it should come back from the top") }` }, "After moving: `if (x < 0 || x > 400) dx = -dx`. The same for `y` with 300."),

L(J, "world", "The third dimension", c`In a ${"`World`"} every place has three numbers: ${"`x`"} to the right, ${"`y`"} **up**, and ${"`z`"} towards you.

${"```"}xoco
import ui

function main() {
    val w = World("My world")
    w.ground(20, 20, "seagreen")
    val cube = w.box(1, 1, 1, "tomato")
    cube.moveTo(0, 0.5, 0)
    val ball = w.sphere(0.5, "gold")
    ball.moveTo(2, 0.5, 0)
    w.camera(3, 3, 6)
    w.orbit()
    while (w.frame()) cube.turn(0, 1, 0)
}
${"```"}

Shapes stay in the world until you ${"`remove()`"} them, so you make them once, and only move them in the loop. ${"`orbit()`"} lets you turn everything with the mouse. ${"`moveTo`"} says where the **middle** of a shape goes: a box that is 1 high stands on the ground when its middle is at 0.5.

**Your turn:** build a tower of ${"`n`"} boxes. Each is 1 by 1 by 1, the first stands on the ground, and the others stand on top of each other.`,
c`import ui

function tower(w: World, n: Int): List<Shape> {
    var boxes: List<Shape> = []
    for (i in 0..<n) {
        val box = w.box(1, 1, 1, "orange")
        boxes.add(box)
    }
    return boxes
}

function main() {
    val w = World("Tower")
    w.ground(20, 20, "seagreen")
    val boxes = tower(w, 6)
    w.camera(6, 5, 9, 0, 3, 0)
    w.orbit()
    while (w.frame()) boxes.last()?.turn(0, 2, 0)
}
`, c`import ui

function tower(w: World, n: Int): List<Shape> {
    var boxes: List<Shape> = []
    for (i in 0..<n) {
        val box = w.box(1, 1, 1, "orange")
        box.moveTo(0, i + 0.5, 0)
        boxes.add(box)
    }
    return boxes
}

function main() {
    val w = World("Tower")
    w.ground(20, 20, "seagreen")
    val boxes = tower(w, 6)
    w.camera(6, 5, 9, 0, 3, 0)
    w.orbit()
    while (w.frame()) boxes.last()?.turn(0, 2, 0)
}
`, { tests: c`test "the first" { val t = tower(World("t"), 3); assert(t[0].y() == 0.5, "the first box should stand on the ground, with its middle at 0.5") }
test "the third" { val t = tower(World("t"), 3); assert(t[2].y() == 2.5, "the middle of the third box should be at 2.5") }
test "no gaps" { val t = tower(World("t"), 5); assert(t.size == 5 && t[3].touches(t[4]) && !t[2].touches(t[4]), "each box should stand on the one below") }` }, "The middle of box number `i` is at `i + 0.5`: `box.moveTo(0, i + 0.5, 0)`."),
];

// ---- the program, piece by piece: what is given, and what has to be found ----
const money = [c`// ---- money ----
// Money is counted in whole cents: 12.50 is 1250. So nothing gets lost by rounding.
String money(int cents) {
    return "" + cents;
}

int? cents(String text) {
    return null;
}
`, c`// ---- money ----
// Money is counted in whole cents: 12.50 is 1250. So nothing gets lost by rounding.
String money(int cents) {
    String sign = cents < 0 ? "-" : "";
    int n = Math.abs(cents);
    return sign + n / 100 + "." + String.format("%02d", n % 100);
}

int? cents(String text) {
    double? n = text.replace(",", ".").toFloat();
    return n == null ? null : (n * 100).roundToInt();
}
`];
const kinds = c`// ---- entries ----
enum Kind { Salary, Food, Rent, Fun, Other }

record Entry(String what, Kind kind, int cents) {}
`, tooMuch = c`
class TooMuch extends Exception {
    TooMuch(String message) { super(message); }
}
`;
const add = [c`    public mutate void add(own Entry entry) {
    }
`, c`    public mutate void add(own Entry entry) {
        entries.add(entry);
    }
`, c`    public mutate void add(own Entry entry) throws TooMuch {
        // is there enough money?
        entries.add(entry);
    }
`, c`    public mutate void add(own Entry entry) throws TooMuch {
        if (balance() + entry.cents() < 0) {
            throw new TooMuch("There is only " + money(balance()) + " left.");
        }
        entries.add(entry);
    }
`];
const balance = [c`
    public int balance() {
        return 0;
    }

    public int count() { return entries.size(); }
`, c`
    public int balance() {
        int sum = 0;
        for (Entry e : entries) sum += e.cents();
        return sum;
    }

    public int count() { return entries.size(); }
`];
const report = [c`
    public int spentOn(Kind kind) {
        return 0;
    }

    public List<List<String>> rows() {
        return [];
    }
`, c`
    public int spentOn(Kind kind) {
        int sum = 0;
        for (Entry e : entries) {
            if (e.kind() == kind && e.cents() < 0) sum -= e.cents();
        }
        return sum;
    }

    public List<List<String>> rows() {
        return entries.map(e -> [e.what(), e.kind().toString(), money(e.cents())]);
    }
`];
const file = [c`
    // One line for each entry: Pizza;Food;-1250
    public String toText() {
        return "";
    }

    public mutate void read(String text) {
        for (String line : text.lines()) {
            String[] parts = line.split(";");
            // skip what is not right, and add the rest
        }
    }
`, c`
    // One line for each entry: Pizza;Food;-1250
    public String toText() {
        String text = "";
        for (Entry e : entries) text += e.what() + ";" + e.kind() + ";" + e.cents() + "\n";
        return text;
    }

    public mutate void read(String text) {
        for (String line : text.lines()) {
            String[] parts = line.split(";");
            if (parts.length != 3) continue;
            Kind? kind = Kind.values().find(k -> k.toString() == parts[1]);
            int? cents = parts[2].toInt();
            if (kind == null || cents == null) continue;
            entries.add(new Entry(parts[0], kind, cents));
        }
    }
`];
const budget = [c`
// ---- budget ----
enum Health { Fine, Careful, Over }

Health health(int spent, int limit) {
    return Health.Fine;
}
`, c`
// ---- budget ----
enum Health { Fine, Careful, Over }

Health health(int spent, int limit) {
    if (spent > limit) return Health.Over;
    return spent * 100 >= limit * 80 ? Health.Careful : Health.Fine;
}
`];
const grow = c`
// ---- looking ahead, on many threads ----
int grow(int cents, int percent, int years) {
    Thread.sleep(100); // as if the bank had to think about it
    double sum = cents;
    for (int y = 0; y < years; y++) sum += sum * percent / 100;
    return sum.roundToInt();
}
`, forecast = [c`
List<int> forecast(int cents, List<int> rates, int years) {
    return rates.map(r -> grow(cents, r, years));
}
`, c`
List<int> forecast(int cents, List<int> rates, int years) {
    val tasks = rates.map(r -> spawn(() -> grow(cents, r, years)));
    return tasks.map(t -> t.wait());
}
`];
const draw = [c`
// ---- the window ----
void draw(Window w, Account account, String page) {
    w.clear();
    w.tabs(["Money", "Budget", "Future"], page);
    // two cards: Balance and Entries

    switch (page) {
        case "Budget" -> {
            // a bar for Kind.Food, and a warning
        }
        case "Future" -> {
            List<int> rates = [1, 2, 3, 4, 5, 6];
            List<int> sums = forecast(account.balance(), rates, 10);
            w.barChart("In 10 years, with 1% to 6% interest", rates.map(r -> r + "%"), sums.map(s -> s / 100.0));
        }
        default -> {
            w.panel("New entry", () -> {
                w.row(() -> {
                    w.field("what", "What for?");
                    w.field("amount", "How much?");
                    w.choice("kind", "Kind", Kind.values().map(k -> k.toString()));
                    w.button("Earn");
                    w.button("Spend", "plain");
                });
            });
            // a table with What, Kind and Amount
        }
    }
}
`, c`
// ---- the window ----
void draw(Window w, Account account, String page) {
    w.clear();
    w.tabs(["Money", "Budget", "Future"], page);
    w.row(() -> {
        w.card("Balance", money(account.balance()));
        w.card("Entries", "" + account.count());
    });
    switch (page) {
        case "Budget" -> {
            w.pieChart("Where the money goes", Kind.values().map(k -> k.toString()), Kind.values().map(k -> account.spentOn(k) / 100.0));
            int spent = account.spentOn(Kind.Food);
            w.bar("Food: " + money(spent) + " of 200.00", spent / 20000.0);
            if (health(spent, 20000) == Health.Over) w.bad("Too much for food!");
        }
        case "Future" -> {
            List<int> rates = [1, 2, 3, 4, 5, 6];
            List<int> sums = forecast(account.balance(), rates, 10);
            w.barChart("In 10 years, with 1% to 6% interest", rates.map(r -> r + "%"), sums.map(s -> s / 100.0));
        }
        default -> {
            w.panel("New entry", () -> {
                w.row(() -> {
                    w.field("what", "What for?");
                    w.field("amount", "How much?");
                    w.choice("kind", "Kind", Kind.values().map(k -> k.toString()));
                    w.button("Earn");
                    w.button("Spend", "plain");
                });
            });
            w.table(["What", "Kind", "Amount"], account.rows());
        }
    }
}
`];
const react = [c`
// What happens after a press. It gives back the page to show next.
String react(Window w, Event e, mutate Account account, String page) {
    if (["Money", "Budget", "Future"].contains(e.button)) return e.button;
    if (e.pressed("Earn") || e.pressed("Spend")) {
        int? amount = cents(e.text("amount"));
        Kind kind = Kind.values().find(k -> k.toString() == e.text("kind")) ?: Kind.Other;
        // no amount: a notice. Otherwise add the entry, and catch TooMuch
    }
    return page;
}
`, c`
// What happens after a press. It gives back the page to show next.
String react(Window w, Event e, mutate Account account, String page) {
    if (["Money", "Budget", "Future"].contains(e.button)) return e.button;
    if (e.pressed("Earn") || e.pressed("Spend")) {
        int? amount = cents(e.text("amount"));
        Kind kind = Kind.values().find(k -> k.toString() == e.text("kind")) ?: Kind.Other;
        if (amount == null || amount <= 0) {
            w.notice("Please type an amount, like 12.50");
        } else {
            try {
                account.add(new Entry(e.text("what"), kind, e.pressed("Spend") ? -amount : amount));
            } catch (TooMuch problem) {
                w.notice(problem.getMessage());
            }
        }
    }
    return page;
}
`];
const interest = c`
    // The bank pays a little for every 1000 cents.
    public mutate void payInterest() {
        int more = balance() / 1000;
        if (more > 0) entries.add(new Entry("Interest", Kind.Other, more));
    }
`;
const run = [c`
// ---- everything together ----
void run(Window w, Shared<Account> shared, int pause) {
    AtomicBoolean open = new AtomicBoolean(true);
    // here the bank starts to work, on its own thread

    String page = "Money";
    while (true) {
        shared.with(a -> draw(w, a, page));
        Event e = w.next(500);
        if (e.isClosed()) break;
        shared.with(a -> { page = react(w, e, mutate a, page); });
    }
    open.set(false);
}
`, c`
// ---- everything together ----
void run(Window w, Shared<Account> shared, int pause) {
    AtomicBoolean open = new AtomicBoolean(true);
    val bank = spawn(() -> {
        while (open.get()) {
            Thread.sleep(pause);
            shared.with(a -> a.payInterest());
        }
    });
    String page = "Money";
    while (true) {
        shared.with(a -> draw(w, a, page));
        Event e = w.next(500);
        if (e.isClosed()) break;
        shared.with(a -> { page = react(w, e, mutate a, page); });
    }
    open.set(false);
    bank.wait();
}
`];
const main = [c`
void main() {
    System.out.println(money(1250));
    System.out.println(cents("7,5"));
}
`, c`
void main() {
    Account account = new Account();
    account.add(new Entry("Job", Kind.Salary, 200000));
    account.add(new Entry("Pizza", Kind.Food, -1250));
    System.out.println(money(account.balance()));
}
`, c`
void main() {
    Account account = new Account();
    account.add(new Entry("Job", Kind.Salary, 200000));
    account.add(new Entry("Pizza", Kind.Food, -1250));
    System.out.println(money(account.spentOn(Kind.Food)));
    for (row in account.rows()) System.out.println(String.join(" | ", row));
}
`, c`
void main() {
    Account account = new Account();
    try {
        account.add(new Entry("Job", Kind.Salary, 200000));
        account.add(new Entry("Car", Kind.Fun, -900000));
    } catch (TooMuch problem) {
        System.out.println(problem.getMessage());
    }
}
`, c`
void main() {
    Account account = new Account();
    account.read("Job;Salary;200000\nrubbish\nPizza;Food;-1250\n");
    System.out.print(account.toText());
}
`, c`
void main() {
    System.out.println(health(5000, 20000));
    System.out.println(health(17000, 20000));
    System.out.println(health(20001, 20000));
}
`, c`
void main() {
    double from = clock();
    for (int sum : forecast(100000, [1, 2, 3, 4, 5, 6], 10)) System.out.println(money(sum));
    System.out.println(clock() - from < 0.4 ? "fast" : "slow");
}
`, c`
void main() {
    Account account = new Account();
    account.read("Job;Salary;200000\nPizza;Food;-21250\n");
    Window w = new Window("Xoco Finance");
    draw(w, account, "Budget");
    val _ = w.next();
}
`, c`
void main() {
    Account account = new Account();
    Window w = new Window("Xoco Finance");
    String page = "Money";
    while (true) {
        draw(w, account, page);
        Event e = w.next();
        if (e.isClosed()) break;
        page = react(w, e, mutate account, page);
    }
}
`, c`
void main() throws String {
    Account account = new Account();
    if (fileExists("money.txt")) account.read(readFile("money.txt"));
    Shared<Account> shared = new Shared<>(account);
    run(new Window("Xoco Finance"), shared, 5000);
    writeFile("money.txt", shared.with(a -> a.toText()));
}
`];
/** The program at step `n`; the piece of that step as a start (0) or solved (1). */
const at = (n, solved) => {
  const p = (list, from) => n < from ? "" : list[n > from || solved ? 1 : 0];
  const adding = n === 2 ? add[solved] : n === 3 ? add[1] : n === 4 ? add[2 + solved] : add[3];
  const account = n < 2 ? "" : `${kinds}${n > 3 ? tooMuch : ""}
class Account {
    private List<Entry> entries = new ArrayList<>();

${adding}${p(balance, 2)}${p(report, 3)}${p(file, 5)}${n > 9 ? interest : ""}}
`;
  return `${n > 7 ? "import ui;\n\n" : ""}${p(money, 1)}${n > 1 ? "\n" : ""}${account}${p(budget, 6)}${n > 6 ? grow : ""}${p(forecast, 7)}${p(draw, 8)}${p(react, 9)}${p(run, 10)}${main[n - 1]}`;
};
const step = (n, id, title, text, tests, hint, must) => L(P, id, `${n}. ${title}`, text, at(n, 0), at(n, 1), { tests, step: n, ...(must ? { must } : {}) }, hint);
const some = c`function some(): Account { var a = Account(); try { a.add(Entry("Job", Kind.Salary, 200000)); a.add(Entry("Pizza", Kind.Food, -1250)); a.add(Entry("Soup", Kind.Food, -300)) } catch (e: TooMuch) { }; return a }
`, plain = c`function some(): Account { var a = Account(); a.add(Entry("Job", Kind.Salary, 200000)); a.add(Entry("Pizza", Kind.Food, -1250)); a.add(Entry("Soup", Kind.Food, -300)); return a }
`;
const project = [
step(1, "p-money", "Money that does not get lost", c`Now you build something real: **Xoco Finance**, a program with a window that keeps track of your money. It takes ten steps, and every step starts from a good version of the one before. At the end there is a certificate with your name on it.

It is written with the types in front, as in Java. Your own answers can use any style.

First: money. A ${"`double`"} cannot hold 0.10 exactly, and after many additions a cent is missing. So real finance programs count in whole **cents**.

**Your turn:**

- ${"`money(1250)`"} gives ${"`\"12.50\"`"}, ${"`money(5)`"} gives ${"`\"0.05\"`"}, and ${"`money(-1250)`"} gives ${"`\"-12.50\"`"}.
- ${"`cents(\"12.50\")`"} gives ${"`1250`"}. A comma works too: ${"`\"7,5\"`"} is 750. For ${"`\"lots\"`"} it gives ${"`null`"}.`,
c`test "money" { assert(money(1250) == "12.50", "1250 cents are 12.50, not $${"{"}money(1250)}") }
test "small money" { assert(money(5) == "0.05" && money(0) == "0.00", "5 cents are 0.05, not $${"{"}money(5)}") }
test "below zero" { assert(money(-1250) == "-12.50" && money(-5) == "-0.05", "-1250 cents are -12.50, not $${"{"}money(-1250)}") }
test "reading" { assert(cents("12.50") == 1250 && cents("7,5") == 750 && cents("0.29") == 29, "12.50 is 1250 cents, 7,5 is 750, and 0.29 is 29") }
test "no number" { assert(cents("lots") == null, "lots is no number") }`, "`n / 100` is the whole part and `n % 100` the cents; `String.format(\"%02d\", x)` always writes two digits. In `cents`, `text.replace(\",\", \".\").toFloat()` may be `null`; `roundToInt()` rounds."),
step(2, "p-account", "The account", c`An ${"`Entry`"} is one thing that happened to your money. Its facts never change, so it is a ${"`record`"}. Money that comes in is above zero, and money that you spend is below zero.

The ${"`Account`"} keeps its list ${"`private`"}: nobody outside can put something strange into it. ${"`add`"} says ${"`mutate`"}, because it changes the account, and ${"`own`"}, because it keeps the entry.

**Your turn:** ${"`add`"} puts an entry into the list, and ${"`balance`"} adds up the cents of all entries.`,
plain + c`test "empty" { assert(Account().balance() == 0, "a new account has nothing in it") }
test "adding" { assert(some().count() == 3, "after three entries, count() should be 3") }
test "balance" { assert(some().balance() == 198450, "200000 - 1250 - 300 is 198450, not $${"{"}some().balance()}") }`, "`entries.add(entry);` in one, and a loop `for (Entry e : entries) sum += e.cents();` in the other."),
step(3, "p-report", "Where did it go?", c`Numbers alone say little. How much went into food?

**Your turn:**

- ${"`spentOn(Kind.Food)`"} adds up what was **spent** on that kind, as a number above zero. Money that came in does not count.
- ${"`rows()`"} gives a row of text for each entry, for a table later: what, kind, and the amount through ${"`money`"}. For example ${"`[\"Pizza\", \"Food\", \"-12.50\"]`"}.`,
plain + c`test "food" { assert(some().spentOn(Kind.Food) == 1550, "1250 and 300 for food are 1550, not $${"{"}some().spentOn(Kind.Food)}") }
test "nothing" { assert(some().spentOn(Kind.Rent) == 0, "nothing was spent on rent") }
test "income" { assert(some().spentOn(Kind.Salary) == 0, "a salary comes in: it is not spent") }
test "rows" { assert(some().rows() == [["Job", "Salary", "2000.00"], ["Pizza", "Food", "-12.50"], ["Soup", "Food", "-3.00"]], "the rows are not right: $${"{"}some().rows()}") }`, "In the loop: `if (e.kind() == kind && e.cents() < 0) sum -= e.cents();`. For the rows: `entries.map(e -> [e.what(), e.kind().toString(), money(e.cents())])`."),
step(4, "p-limit", "Not more than there is", c`Nobody can spend money that is not there. ${"`TooMuch`"} is a mistake of your own, and ${"`throws TooMuch`"} promises that everybody who calls ${"`add`"} has to think about it. Xoco checks that.

**Your turn:** when the balance would fall below zero, throw a ${"`TooMuch`"} with the text ${"`There is only 1984.50 left.`"} (with the real balance), and do not add the entry. Spending everything down to 0.00 is fine.`,
some + c`function tryIt(mutate a: Account, cents: Int): String = try { a.add(Entry("Car", Kind.Fun, cents)); "fine" } catch (e: TooMuch) { e.getMessage() }
test "too much" { var a = some(); assert(tryIt(mutate a, -900000) == "There is only 1984.50 left.", "it should say: There is only 1984.50 left.") }
test "it is not added" { var a = some(); val _ = tryIt(mutate a, -900000); assert(a.count() == 3, "the entry should not be added") }
test "everything" { var a = some(); assert(tryIt(mutate a, -198450) == "fine" && a.balance() == 0, "spending exactly everything is allowed") }`, "Before adding: `if (balance() + entry.cents() < 0) throw new TooMuch(\"There is only \" + money(balance()) + \" left.\");`"),
step(5, "p-file", "Remember it", c`When a program ends, it forgets everything. So the account becomes text, one line for each entry, and the text goes into a file.

A file can be broken: somebody may have changed it. A good program does not fall over because of that.

**Your turn:**

- ${"`toText()`"} writes a line like ${"`Pizza;Food;-1250`"} for each entry, each with a ${"`\\n`"} behind it.
- ${"`read(text)`"} adds an entry for every good line. It skips lines that do not have three parts, that have an unknown kind, or that have no number.`,
some + c`test "writing" { assert(some().toText() == "Job;Salary;200000\nPizza;Food;-1250\nSoup;Food;-300\n", "toText() gives $${"{"}some().toText()}") }
test "there and back" { var a = Account(); a.read(some().toText()); assert(a.toText() == some().toText() && a.count() == 3, "reading what was written should give the same account") }
test "rubbish" { var a = Account(); a.read("rubbish\n;;\nPizza;Banana;5\nPizza;Food;x\nTea;Food;200\n"); assert(a.toText() == "Tea;Food;200\n", "only the line with Tea is good") }`, "`Kind.values().find(k -> k.toString() == parts[1])` is the kind or `null`, and `parts[2].toInt()` the number or `null`. `continue;` goes on with the next line."),
step(6, "p-budget", "A budget", c`A good finance program warns you before it is too late.

**Your turn:** ${"`health(spent, limit)`"} says how a budget is doing:

- ${"`Health.Over`"} when more was spent than the limit,
- ${"`Health.Careful`"} from 80 percent of the limit,
- ${"`Health.Fine`"} below that.

Stay with whole numbers: ${"`spent * 100 >= limit * 80`"} asks for the 80 percent without a single decimal.`,
c`test "fine" { assert(health(0, 20000) == Health.Fine && health(15999, 20000) == Health.Fine, "159.99 of 200.00 is fine") }
test "careful" { assert(health(16000, 20000) == Health.Careful && health(20000, 20000) == Health.Careful, "160.00 of 200.00 is 80 percent, so be careful, up to 200.00") }
test "over" { assert(health(20001, 20000) == Health.Over, "200.01 of 200.00 is over") }`, "First ask for `Over`, because it is the strongest: `if (spent > limit) return Health.Over;`"),
step(7, "p-threads", "Many threads at once", c`How much will it be in ten years? That depends on the interest, so the program works it out for several rates. The bank needs a moment for each, and one after the other takes too long.

Threads work at the same time. ${"`spawn(() -> ...)`"} starts one and gives a task, and ${"`wait()`"} on the task gives its result. In other languages, threads that touch the same data are a famous source of mistakes. Xoco does not let you build those.

**Your turn:** let ${"`forecast`"} ask for all rates at the same time. The results stay in the order of the rates.`,
c`test "the sums" { assert(forecast(10000, [0, 2, 10], 2) == [10000, 10404, 12100], "the sums are not right: $${"{"}forecast(10000, [0, 2, 10], 2)}") }
test "at the same time" { val from = clock(); val _ = forecast(10000, [1, 2, 3, 4, 5, 6, 7, 8], 5); assert(clock() - from < 0.6, "eight rates should take about as long as one, but they took $${"{"}(clock() - from).format(1)} seconds") }`, "First start all: `val tasks = rates.map(r -> spawn(() -> grow(cents, r, years)));`. Only then wait: `return tasks.map(t -> t.wait());`"),
step(8, "p-window", "The window", c`Time to see something. ${"`draw`"} shows the account in a window with three pages. The page ${"`Future`"} and the form are there already. Press Run to look at it as often as you like.

**Your turn:**

- Two cards: ${"`Balance`"} with the balance through ${"`money`"}, and ${"`Entries`"} with the number of entries.
- On the page ${"`Budget`"}: a ${"`bar`"} with the text ${"`Food: 212.50 of 200.00`"} for what was spent on food, and the part that is used up (${"`spent / 20000.0`"}). When ${"`health(spent, 20000)`"} is ${"`Over`"}, also ${"`w.bad(\"Too much for food!\")`"}. A ${"`pieChart`"} looks nice too.
- On the page ${"`Money`"}: a ${"`table`"} with the head ${"`What`"}, ${"`Kind`"}, ${"`Amount`"} and the rows of the account.`,
some + c`function page(text: String, name: String): String { val w = Window("t"); var a = Account(); a.read(text); draw(w, a, name); return w.page() }
test "the cards" { val p = page(some().toText(), "Money"); assert("Balance: 1984.50" in p && "Entries: 3" in p, "there should be the cards Balance with 1984.50 and Entries with 3") }
test "the table" { val p = page(some().toText(), "Money"); assert("What | Kind | Amount" in p && "Pizza | Food | -12.50" in p, "the page Money should have a table with What, Kind and Amount") }
test "the bar" { val p = page("Pizza;Food;-5000\n", "Budget"); assert("Food: 50.00 of 200.00 25%" in p && !("Too much" in p), "the page Budget should have a bar: Food: 50.00 of 200.00") }
test "the warning" { assert("Too much for food!" in page("Pizza;Food;-20001\n", "Budget"), "200.01 for food is over the budget of 200.00, so there should be a warning") }`, "`w.card(\"Balance\", money(account.balance()));` and `w.table([\"What\", \"Kind\", \"Amount\"], account.rows());`. For the bar: `int spent = account.spentOn(Kind.Food); w.bar(\"Food: \" + money(spent) + \" of 200.00\", spent / 20000.0);`"),
step(9, "p-react", "Make it work", c`The window looks good, but nothing happens yet. ${"`react`"} gets the event, changes the account, and gives back the page to show next. ${"`mutate Account account`"} says: this function changes the account that it is given.

Never trust what comes from outside. Somebody will type ${"`lots`"} as the amount.

**Your turn:** after ${"`Earn`"} or ${"`Spend`"}:

- Without a good amount (${"`null`"}, or not above zero), show a ${"`w.notice(...)`"} and add nothing.
- Otherwise add an entry with the text of the field ${"`what`"}, the kind, and the amount, which is below zero for ${"`Spend`"}.
- Catch ${"`TooMuch`"} and show its message as a notice.`,
some + c`function after(button: String, what: String, amount: String): String { val w = Window("t"); var a = Account(); a.read("Job;Salary;10000\n"); w.press(button, ["what": what, "amount": amount, "kind": "Food"]); val _ = react(w, w.next(), mutate a, "Money"); return a.toText() }
test "earning" { assert(after("Earn", "Gift", "5") == "Job;Salary;10000\nGift;Food;500\n", "Earn with 5 should add 500 cents, but the account is $${"{"}after("Earn", "Gift", "5")}") }
test "spending" { assert(after("Spend", "Tea", "2,50") == "Job;Salary;10000\nTea;Food;-250\n", "Spend with 2,50 should add -250 cents") }
test "no amount" { assert(after("Earn", "Gift", "lots") == "Job;Salary;10000\n" && after("Spend", "Trick", "-5") == "Job;Salary;10000\n", "lots and -5 are no good amounts, so nothing should be added") }
test "too much" { assert(after("Spend", "Car", "9999") == "Job;Salary;10000\n", "there is not enough money for the car") }
test "the pages" { val w = Window("t"); var a = Account(); w.press("Budget"); assert(react(w, w.next(), mutate a, "Money") == "Budget", "a press on Budget should open that page") }`, "`if (amount == null || amount <= 0) { w.notice(...); } else { try { account.add(new Entry(e.text(\"what\"), kind, e.pressed(\"Spend\") ? -amount : amount)); } catch (TooMuch problem) { w.notice(problem.getMessage()); } }`"),
step(10, "p-live", "Alive", c`The last step puts everything together. While you use the window, the bank works on **its own thread** and pays interest. Two threads, one account: that is where other languages break.

${"`Shared<Account>`"} is an account with a lock. ${"`shared.with(a -> ...)`"} lets one thread in at a time, and there is no other way to the account. Forgetting the lock is not possible.

**Your turn:** start the bank with ${"`spawn`"}. As long as ${"`open.get()`"} is true, it sleeps ${"`pause`"} milliseconds and then pays: ${"`shared.with(a -> a.payInterest())`"}. At the end, wait for the bank, so that no thread is left behind.

Then press Run, and use your own finance program. It remembers everything in ${"`money.txt`"}. After that, the last questions, and your certificate.`,
c`test "the bank pays" {
    var a = Account(); a.read("Job;Salary;100000\n")
    val shared = Shared(a)
    val w = Window("t")
    w.press("Future")
    w.press("Money")
    run(w, shared, 10)
    assert(shared.with { it.balance() } > 100000, "after a while the bank should have paid interest")
}
test "it stops" {
    var a = Account(); a.read("Job;Salary;100000\n")
    val shared = Shared(a)
    run(Window("t"), shared, 10)
    val then = shared.with { it.balance() }
    sleep(80)
    assert(shared.with { it.balance() } == then, "when the window is closed, the bank should stop: wait for it at the end")
}
test "the window works" {
    val shared = Shared(Account())
    val w = Window("t")
    w.press("Earn", ["what": "Job", "amount": "50", "kind": "Salary"])
    w.press("Budget")
    run(w, shared, 1000)
    assert(shared.with { it.count() } >= 1 && "<Budget>" in w.page(), "after Earn there should be an entry, and after Budget that page")
}`, "`val bank = spawn(() -> { while (open.get()) { Thread.sleep(pause); shared.with(a -> a.payInterest()); } });` before the loop, and `bank.wait();` at the end.", [[/spawn/, "The bank needs a thread of its own: use spawn."], [/\.\s*wait\s*\(\s*\)/, "Wait for the bank at the end, with wait()."]]),
];
export const more = [...intro, ...project];
