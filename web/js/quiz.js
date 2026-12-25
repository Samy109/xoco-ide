// Questions for every lesson: [question, [the right answer, wrong ones...], why, code].
// With code, the right answer is what it prints, or `!` in front of the code says that it has a mistake.
const c = String.raw;
export const quiz = {
hello: [["What does this print?", ["Hi\nthere", "Hi there", "Hithere"], "Every `println` ends its line, so the next one starts below.", c`println("Hi")
println("there")`], ["What does the computer do with `// say hello`?", ["Nothing: it is a note for people", "It prints: say hello", "It says that there is a mistake"], "Everything behind `//` is skipped."]],
names: [["What does this print?", ["5", "2", "3"], "`x += 3` adds 3 to what `x` was.", c`var x = 2
x += 3
println(x)`], ["Why is this not allowed?", ["A `val` cannot change", "`score` needs a type", "7 is too big"], "`val` is for ever. Use `var` for what changes.", c`!val score = 5
score = 7
println(score)`]],
text: [["What does this print?", ["n is 4, n + 1 is 5", "$n is 4, n + 1 is 5", "n is 4, n + 1 is 4 + 1"], "Only what stands behind a `$` is worked out.", c`val n = 4
println("n is $n, n + 1 is ${"${n + 1}"}")`], ["When do you need `${...}` and not only `$`?", ["For anything longer than a name", "Only for numbers", "Only at the start of a text"], "`$name` is enough for a name; everything else goes into `${...}`."]],
ask: [["What kind of value does `ask` give back?", ["Text", "A number", "Nothing"], "Whatever somebody types is text, also when it looks like a number."], ["Someone answers 5 to `val n = ask(\"How many? \")`. What does `n + \"5\"` give?", ["55", "10", "A mistake"], "`n` is text, and `+` puts texts behind each other."]],
if: [["What does this print?", ["B", "A", "C"], "8 is not above 10, but it is above 5. After the first match, the rest is skipped.", c`val x = 8
if (x > 10) println("A") else if (x > 5) println("B") else println("C")`], ["What does this print?", ["true\nfalse", "true\ntrue", "false\ntrue"], "`||` needs one side to be true, and `&&` needs both.", c`val rain = true
val cold = false
println(rain || cold)
println(rain && cold)`]],
when: [["What does this print?", ["medium", "small", "big"], "`4..6` includes the 4 and the 6.", c`println(when (6) { 1..3 -> "small"; 4..6 -> "medium"; else -> "big" })`], ["Why does this `when` need an `else`?", ["There has to be an answer for every number", "Every `when` has exactly three lines", "It makes it faster"], "There are more numbers than 1 and 2, and Xoco does not let you forget them.", c`!val n = 3
println(when (n) { 1 -> "one"; 2 -> "two" })`]],
for: [["What does this print?", ["6", "3", "123"], "It adds 1, 2 and 3.", c`var sum = 0
for (i in 1..3) sum += i
println(sum)`], ["How often does `for (i in 0..<5)` go around?", ["5 times", "4 times", "6 times"], "0, 1, 2, 3 and 4: `..<` leaves the last number out."]],
while: [["What does this print?", ["8", "16", "4"], "2, 4, 8: then 8 is not below 8 any more.", c`var n = 1
while (n < 8) n *= 2
println(n)`], ["What happens when the condition of a `while` stays true for ever?", ["It never stops, unless there is a `break`", "It stops after 1000 times", "Xoco skips it"], "Something in the loop has to change what the condition asks for."]],
steps: [["What does this print?", ["10\n7\n4", "10\n7\n4\n1", "7\n4\n1"], "It goes down in steps of 3, as long as it does not pass 3.", c`for (i in 10 downTo 3 step 3) println(i)`], ["Which numbers does `0..10 step 5` have?", ["0, 5, 10", "0, 5", "5, 10"], "The end belongs to it, when a step lands on it.", c`println((0..10 step 5).toList().joinToString(", "))`]],
fizz: [["What is `17 % 5`?", ["2", "3", "3.4"], "5 fits three times into 17, and 2 are left.", c`println(17 % 5)`], ["Why does Fizz buzz ask for 15 before 3 and 5?", ["Or 15 would already be taken by 3", "15 is a bigger number", "The order does not matter"], "The first match wins, and 15 is also a multiple of 3."]],
fun: [["What does this print?", ["9", "3", "33"], "The function gives back `n * n`.", c`function square(n: Int): Int { return n * n }
println(square(3))`], ["What does `: Int` behind the brackets of a function say?", ["What it gives back", "What it is given", "How often it can be called"], "The types inside the brackets are what it is given."]],
short: [["What does this print?", ["14", "7", "77"], "A function with `=` gives back what stands behind it.", c`function twice(n: Int) = n * 2
println(twice(7))`], ["What does this print?", ["Hello, you!", "Hello, !", "A mistake"], "Without a value, the parameter takes the one behind its `=`.", c`function hello(name: String = "you") = "Hello, $name!"
println(hello())`]],
"text-fun": [["What does this print?", ["4", "5", "3"], "`trim()` takes away the spaces at both sides, and Xoco has 4 letters.", c`println(" Xoco ".trim().size)`], ["What does this print?", ["OCOX", "XOCO", "ocox"], "First backwards, then in capitals.", c`println("xoco".reversed().uppercase())`]],
list: [["What does this print?", ["b", "a", "c"], "Counting starts at 0.", c`val l = ["a", "b", "c"]
println(l[1])`], ["What happens with `l[3]` when `l` has 3 items?", ["The program stops with a clear message", "It gives the last item", "It gives some random value"], "The items have the numbers 0, 1 and 2. In C this reads foreign memory; Xoco never does."]],
lambda: [["What does this print?", ["[4, 16]", "[2, 4]", "[1, 4, 9, 16]"], "`filter` keeps the even ones, and `map` squares them.", c`println([1, 2, 3, 4].filter { it % 2 == 0 }.map { it * it })`], ["What is `it` in `names.map { it.size }`?", ["Each item, one after the other", "The whole list", "The number of items"], "The lambda runs once for each item."]],
sort: [["What does this print?", ["[\"fig\", \"kiwi\", \"apple\"]", "[\"apple\", \"fig\", \"kiwi\"]", "[\"apple\", \"kiwi\", \"fig\"]"], "It sorts by how long the words are.", c`println(["apple", "fig", "kiwi"].sortedBy { it.size })`], ["What is the difference between `sort()` and `sorted()`?", ["`sort()` changes the list, `sorted()` makes a new one", "`sorted()` is only for text", "There is none"], "So `sorted()` also works on a `val`."]],
build: [["What does this print?", ["[1, 4, 9]", "[1, 2, 3]", "[2, 4, 6]"], "It makes `n * n` for each `n`.", c`println([n * n for n in 1..3])`], ["What does this print?", ["[2, 4]", "[1, 3, 5]", "[1, 2, 3, 4, 5]"], "Only those come in for which the `if` is true.", c`println([n for n in 1..5 if n % 2 == 0])`]],
map: [["What does this print?", ["3", "2", "0"], "`?:` is only used when the key is not there.", c`val ages = ["Ann": 3]
println(ages["Ann"] ?: 0)`], ["What does a map give for a key that it does not have?", ["`null`", "0", "The program stops"], "That is why Xoco asks what to do then."]],
queues: [["A queue gets 1, 2 and 3. What comes out first?", ["1", "3", "2"], "First in, first out, as at a shop."], ["A stack gets 1, 2 and 3. What comes out first?", ["3", "1", "2"], "The last one lies on top."]],
null: [["What does this print?", ["nobody", "null", "0"], "`name` is `null`, so `?:` gives the other value.", c`val name: String? = null
println(name ?: "nobody")`], ["What does the `?` in `String?` say?", ["There may be nothing in it", "Nobody knows the type", "The text is a question"], "Without the `?`, `null` is not allowed, and so it can never surprise you."]],
numbers: [["What does this print?", ["-1", "0", "abc"], "`abc` is no number, so `toInt()` gives `null`, and `?:` gives -1.", c`println("abc".toInt() ?: -1)`], ["Why does `\"42\".toInt()` give an `Int?` and not an `Int`?", ["Text does not have to be a number", "42 is too small", "It is always `null`"], "Xoco cannot know what somebody will type."]],
class: [["What does this print?", ["Rex barks", "Dog barks", "name barks"], "Each object has its own `name`.", c`class Dog(val name: String) { function bark() { println("$name barks") } }
val d = Dog("Rex")
d.bark()`], ["What is the difference between a class and an object?", ["The class is the plan, the object is made from it", "There is none", "An object can hold many classes"], "From one plan you can make as many objects as you like."]],
"java-style": [["What does this print?", ["12", "7", "34"], "`int` in front is the same as `: Int` behind.", c`int area(int a, int b) { return a * b; }
void main() { println(area(3, 4)); }`], ["What does `void` say?", ["The function gives nothing back", "The function does nothing", "The function is empty"], "`void` is the Java word for a function without a result."]],
"java-class": [["What does this print?", ["2", "1", "0"], "`hit()` ran twice.", c`class Counter {
    private int n = 0;
    public mutate void hit() { n++; }
    public int get() { return n; }
}
void main() { Counter c = new Counter(); c.hit(); c.hit(); System.out.println(c.get()); }`], ["What does `private` do?", ["Only the class itself can use it", "It hides the class from the computer", "It makes a value faster"], "So nobody outside can break what is inside."]],
switch: [["What does this print?", ["weekend", "weekday", "weekday\nweekend"], "One arrow, one answer: nothing falls through to the next line.", c`void main() {
    int day = 7;
    switch (day) {
        case 6, 7 -> println("weekend");
        default -> println("weekday");
    }
}`], ["What is `default` in a `switch`?", ["What happens when nothing else fits", "The first line", "The fastest line"], "It is the `else` of a `switch`."]],
mutate: [["What does this print?", ["1", "0", "2"], "`up()` changes the object itself.", c`class Lift(var floor: Int = 0) { mutate function up() { floor += 1 } }
var l = Lift()
l.up()
println(l.floor)`], ["What does `mutate` in front of a function say?", ["It may change its object", "It is slower", "It can only be called once"], "So you can see from outside which calls change something."]],
init: [["When does `init { }` run?", ["Once, when the object is made", "Before every function", "When the program ends"], "It gets the object ready."], ["What does this print?", ["ready\n6", "6\nready", "6"], "First the object is made, with its `init`, and then the `println` runs.", c`class Box(val w: Int, val h: Int) {
    val area: Int
    init { area = w * h; println("ready") }
}
println(Box(2, 3).area)`]],
data: [["What does this print?", ["true", "false", "Point(1, 2)"], "Two of them are equal when everything in them is equal.", c`data class Point(val x: Int, val y: Int)
println(Point(1, 2) == Point(1, 2))`], ["What does this print?", ["Point(x=1, y=5)", "Point(x=1, y=2)", "5"], "`copy` makes a new one with a few things changed.", c`data class Point(val x: Int, val y: Int)
println(Point(1, 2).copy(y = 5))`]],
enum: [["Why can a `when` over an enum do without `else`?", ["Xoco knows all the cases", "It guesses the rest", "An enum has only two cases"], "And when you add a case later, Xoco shows you every `when` that misses it."], ["What does this print?", ["Red", "0", "Light.Red"], "An enum value prints its own name.", c`enum Light { Red, Green }
println(Light.Red)`]],
interface: [["What is an interface?", ["A promise about what something can do", "A window", "A class with only one object"], "Whoever makes the promise has to keep it, and Xoco checks that."], ["What does this print?", ["Wuff\nMiau", "Wuff", "Miau\nWuff"], "Each one keeps the promise in its own way.", c`interface Animal { function sound(): String }
class Dog : Animal { override function sound() = "Wuff" }
class Cat : Animal { override function sound() = "Miau" }
for (a in [Dog(), Cat()] as List<Animal>) println(a.sound())`]],
extend: [["What does this print?", ["I am a cat", "I am an animal", "I am an animal\nI am a cat"], "`override` puts the new function in place of the old one.", c`open class Animal { open function say() = "I am an animal" }
class Cat : Animal() { override function say() = "I am a cat" }
println(Cat().say())`], ["What does a class get from the class that it extends?", ["Everything that is not private", "Only the names", "Nothing, until you copy it"], "That is what extending is for: build on what is there."]],
as: [["What does `x is Dog` ask?", ["Is this object a Dog?", "Is the variable called Dog?", "Can it become a Dog?"], "After it, Xoco knows inside the `if` that `x` is a `Dog`."], ["What does `x as? Dog` give when `x` is a cat?", ["`null`", "The program stops", "A dog that meows"], "The `?` makes it careful."]],
"add-on": [["What does this print?", ["hello!", "hello", "!hello"], "Inside the function, `this` is the text.", c`function String.loud(): String = this + "!"
println("hello".loud())`], ["Can `function String.shout()` change what is inside the class `String`?", ["No, it only adds a new function from outside", "Yes, for all programs", "Yes, but only the private parts"], "It can use what is public, like everybody else."]],
same: [["What does this print?", ["V(x=4)", "V(x=1)", "13"], "`+` calls the function `plus`.", c`data class V(val x: Int) { function plus(o: V) = V(x + o.x) }
println(V(1) + V(3))`], ["Which function does `a[i]` call on your own class?", ["`get`", "`find`", "`at`"], "And `a[i] = x` calls `set`."]],
own: [["A function gets `items: List<Int>` without any word in front. What may it do?", ["Only look", "Change the list", "Keep the list"], "`mutate` is for changing, and `own` for keeping."], ["Why does the call say `add(mutate list)`?", ["So that you see that the list will change", "It makes a copy", "To make it faster"], "No surprise: whoever reads the call knows."]],
move: [["Why is this a mistake?", ["`a` was given away, so it is gone", "A list cannot be printed", "`b` is never used"], "A thing has one owner. Use `a.clone()` when both need one.", c`!function main() {
    val a = [1, 2]
    val b = a
    println(b)
    println(a)
}`], ["Why does Xoco need no garbage collector?", ["It knows the owner, so it knows when a thing is done with", "It never frees memory", "It cleans up once a day"], "When the owner is gone, the memory is free, at that very moment."]],
throws: [["What does `throws String` say?", ["It can fail, and then there is a text that says why", "It prints a text", "It never fails"], "Everybody who calls it has to think about that."], ["What happens after a `throw` in a function?", ["The function ends at once", "The next line runs", "The computer restarts"], "The problem goes to whoever called it."]],
catch: [["What does this print?", ["oops\ndone", "done", "1\noops\ndone"], "The problem comes before the `println`, and `finally` always runs.", c`function f(): Int throws String { throw "oops" }
try { println(f()) } catch (e) { println(e) } finally { println("done") }`], ["When does `finally { }` run?", ["Always", "Only after a problem", "Only when all went well"], "It is the place to clean up."]],
kinds: [["Why give each problem its own type?", ["So the caller can do something different for each", "It makes the program shorter", "Text is not allowed"], "Too poor is something else than closed."], ["What happens with a problem that no `catch` fits?", ["Xoco says so before the program runs", "It is forgotten", "The first `catch` takes it"], "You cannot forget one."]],
tests: [["What does a `test` block do in the finished program?", ["Nothing: it only runs when you test", "It runs first", "It makes the program slower"], "So you can write as many as you like."], ["Which test is the most useful?", ["One that tries the edges, like 0 and the largest value", "One that is always true", "One without `assert`"], "Mistakes love the edges."]],
generic: [["What does this print?", ["b\n2", "a\n1", "b\n1"], "`T` is text in one call and a number in the other.", c`function <T> last(items: List<T>): T = items[items.size - 1].clone()
println(last(["a", "b"]))
println(last([1, 2]))`], ["What is the `T` in `Box<T>`?", ["A type that is chosen later", "A text", "A class with the name T"], "`Box<Int>` holds numbers, and `Box<String>` holds text."]],
spawn: [["Three tasks sleep 100 milliseconds each, at the same time. How long do all take?", ["About 100 milliseconds", "300 milliseconds", "33 milliseconds"], "They wait together."], ["Several tasks change one number. What do you need?", ["`Shared`", "A `var`", "More tasks"], "Only one task at a time gets in, and Xoco does not let you go around it."]],
yield: [["What does this print?", ["1\n2", "1\n2\n3", "2\n3"], "The `break` stops asking, so the third is never handed out.", c`function count(): Channel<Int> { for (i in 1..3) yield i }
for (n in count()) { if (n == 3) break
 println(n) }`], ["Why may a function with `yield` go on for ever?", ["It only works when somebody asks for the next value", "It is very fast", "It may not"], "Between two values it waits."]],
dates: [["What does this print?", ["2024-02-29", "2024-02-31", "2024-03-02"], "2024 is a leap year, and its February ends on the 29th.", c`import time
function main() { println(Date(2024, 1, 31).plusMonths(1)) }`], ["What does `Date.parse(\"2026-02-30\")` give?", ["`null`", "March 2nd", "February 28th"], "That day does not exist."]],
shop: [["`items[name]!!`: what does `!!` say?", ["I am sure that it is there", "This is important", "Make it if it is missing"], "If you are wrong, the program stops with a clear message."], ["Why is `items` private in `Shop`?", ["So that only `add` and `buy` can change it", "So that it is faster", "So that nobody can see the price"], "Then the rules of the shop always hold."]],
window: [["What does `next()` do?", ["It shows the window and waits until something happens", "It opens a second window", "It goes to the next line"], "Until then your program sleeps, and costs nothing."], ["In which order do things stand in a window?", ["In the order in which you draw them", "By their size", "By their name"], "From top to bottom, and next to each other inside a `row`."]],
press: [["What happens without `w.clear()` at the start of the loop?", ["Everything is there twice, then three times", "Nothing", "The window closes"], "Drawing adds to what is there."], ["Why ask `isClosed()`?", ["Or the loop would go on without a window", "To close the window", "To see if a button was pressed"], "Somebody closed it, so the program should end."]],
fields: [["Somebody types `12 apples`. What does `e.number(\"amount\")` give?", ["`null`", "12", "The program stops"], "It is no number, and you decide what happens then."], ["How do you know if a box is checked?", ["`e.isOn(name)`", "`e.pressed(name)`", "`e.number(name)`"], "Pressing is for buttons."]],
draw: [["Where is the point 0, 0 of a `Canvas`?", ["At the top left", "At the bottom left", "In the middle"], "And `y` counts down."], ["You draw a red circle, and then a blue one at the same place. What do you see?", ["The blue one", "The red one", "A purple one"], "What comes later is painted on top."]],
game: [["What is the difference between `isDown` and `wasPressed`?", ["`isDown` is true as long as the key is held", "There is none", "`wasPressed` is only for the mouse"], "Walk with `isDown`, and jump with `wasPressed`."], ["Why does the picture have to be cleared each time?", ["Or the ball would leave a trail", "Or the window closes", "It does not have to be"], "The old picture is still there. Try it: a trail can be pretty."]],
world: [["Which way does `y` go in a `World`?", ["Up", "Down", "Towards you"], "In a `Canvas` it goes down, and in a `World` up."], ["Where do you make the shapes of a world?", ["Once, before the loop", "In every picture again", "After the loop"], "They stay. In the loop you only move them."]],
"p-money": [["Why does Xoco Finance count in cents?", ["Decimal numbers cannot hold every cent exactly", "Cents look nicer", "`int` is the only number type"], "In `double`, 0.1 + 0.2 is not exactly 0.3. For money that is not good enough."], ["What does this print?", ["false", "true", "0.3"], "Decimal numbers are kept in halves, quarters, eighths and so on, and 0.1 does not fit.", c`println(0.1 + 0.2 == 0.3)`], ["What does this print?", ["12\n50", "12.5\n50", "50\n12"], "Dividing whole numbers drops the rest, and `%` is the rest.", c`println(1250 / 100)
println(1250 % 100)`]],
"p-account": [["Why is `Entry` a record?", ["What happened does not change any more", "Records are bigger", "Only records fit into a list"], "Plain facts, equal when everything in them is equal."], ["Why does `add` say `own Entry entry`?", ["The account keeps it", "The account prints it", "The entry gets changed"], "It moves into the list, and belongs to the account from then on."], ["Why is there no variable for the balance?", ["It comes from the entries, so it can never be wrong", "It would be too big", "A class cannot have a number"], "Two places for one fact will differ some day."]],
"p-report": [["What does this print?", ["5", "-5", "0"], "Taking away something below zero adds it.", c`var sum = 0
sum -= -5
println(sum)`], ["`rows()` gives text and no entries. Why?", ["A window needs text, and the rules for it stay in one place", "Entries cannot leave a class", "Text is faster"], "The window does not have to know about cents."]],
"p-limit": [["Why check before adding, and not after?", ["Then a refused entry leaves no trace", "It is faster", "After adding, nothing can be checked"], "An account should never be wrong, not even for a moment."], ["What does `throws TooMuch` do for the caller?", ["It has to think about the problem, or Xoco complains", "Nothing, it is a note", "It catches the problem"], "In many languages it is easy to forget. Not here."], ["The balance is 100 and somebody spends 100. What is right?", ["It is allowed", "It is refused", "The program stops"], "The new balance is 0, and 0 is not below 0. Edges like this deserve a test."]],
"p-file": [["What should a program do with a broken line in a file?", ["Skip it or tell somebody, but go on", "Stop", "Delete the file"], "Never trust what comes from outside."], ["What does this print?", ["2", "3", "1"], "One `;`, so two parts.", c`println("Pizza;Food".split(";").size)`], ["What goes wrong when somebody types `Fish;Chips` as the text of an entry?", ["The line gets four parts and is skipped when it is read", "Nothing", "The file is deleted"], "Good eye! Real programs write such signs in another way, or do not allow them. Try to repair it later."]],
"p-budget": [["In which order should you ask?", ["First `Over`, then `Careful`, then `Fine`", "First `Fine`, then the rest", "It does not matter"], "Whoever is over 100 percent is also over 80 percent."], ["Why an enum, and not the texts \"fine\" and \"over\"?", ["A typing mistake is found before the program runs", "Texts cannot be compared", "An enum is shorter"], "`Health.Ovr` is a mistake that Xoco sees. \"ovr\" is not."]],
"p-threads": [["What is wrong with `rates.map(r -> spawn(() -> grow(cents, r, years)).wait())`?", ["It waits for each one before the next starts", "It gives the wrong sums", "It does not compile"], "First start all of them, and then wait."], ["Two threads add 1 to the same plain variable. What happens in Xoco?", ["It does not compile", "Sometimes one gets lost", "The computer hangs"], "In C++ or Java, one gets lost now and then, and nobody finds out why. That is called a data race."], ["Eight tasks need 100 milliseconds each. Who is ready first?", ["Nobody knows, but the results stay in order", "Always the first", "Always the last"], "You wait for them in the order of the list."]],
"p-window": [["`draw` gets the account without `mutate`. What does that promise?", ["Drawing never changes the money", "The account is empty", "The window is faster"], "And Xoco checks the promise."], ["Why does `draw` make the whole window new each time?", ["Then it always shows what is true now", "Windows can only be drawn once", "To make it blink"], "You never have to remember what to change. Xoco only touches what is different."]],
"p-react": [["Somebody types -5 into the amount and presses `Spend`. What if nobody checked?", ["Spending would make them richer", "Nothing", "The window would close"], "Minus and minus is plus. Real thieves have tried this with real shops."], ["Why does `react` give back the page?", ["So that one place decides what is shown", "Functions must give something back", "To close the window"], "The loop draws whatever page it gets."]],
"p-live": [["What does a `Shared` make sure of?", ["Only one thread is inside at a time", "Threads run faster", "The value never changes"], "It is a lock that you cannot forget."], ["Why does `run` wait for the bank at the end?", ["So that it cannot pay while the account is being saved", "To get more interest", "Threads never end by themselves"], "First everybody stops, and then the books are closed."], ["What is the balance after 200000 and -1250 cents, as money?", ["1987.50", "198750", "1987.05"], "198750 cents.", c`println((198750 / 100) + "." + 198750 % 100)`], ["Which of these can happen in a Xoco program that compiles?", ["It can still do the wrong thing", "It uses memory that is already free", "Two threads trample on the same value"], "Xoco keeps out whole families of mistakes. What the program should do is still your part, and that is what tests are for."], ["What does this print?", ["Careful", "Fine", "Over"], "17000 of 20000 is 85 percent.", c`enum Health { Fine, Careful, Over }
Health health(int spent, int limit) {
    if (spent > limit) return Health.Over;
    return spent * 100 >= limit * 80 ? Health.Careful : Health.Fine;
}
void main() { println(health(17000, 20000)); }`], ["Where is your money when the program is closed?", ["In the file `money.txt`", "In the window", "In the thread of the bank"], "`main` writes it at the end and reads it at the start."]],
};
