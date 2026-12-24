// The course. Each lesson: a text, a program to finish, and how the answer is checked:
// `out` is what it should print, `tests` are Xoco tests, `must` are things the code has to have.
const L = (part, id, title, text, code, answer, check, hint) => ({ part, id, title, text, code, answer, hint, ...check });
const A = "First steps", B = "Repeating", C = "Functions", D = "Lists and maps", E = "Maybe nothing", F = "Your own types", G = "Who owns it?", H = "When things go wrong", I = "Bigger programs";
export const lessons = [
L(A, "hello", "Say hello", `A program is a list of things to do, from top to bottom. \`println\` prints a line. Text goes between quotes.

\`\`\`xoco
println("Good morning")
\`\`\`

Behind \`//\` you can write a note for people. The computer skips it.

**Your turn:** print \`Hello, Xoco!\``,
`// Write your program here
`, `println("Hello, Xoco!")
`, { out: "Hello, Xoco!" }, `Use \`println("...")\` and put the exact text between the quotes.`),

L(A, "names", "Remember things", `\`val\` gives a value a name. It stays the same for ever. \`var\` is for a value that can change.

\`\`\`xoco
val name = "Ada"
var score = 10
score += 5
println(score)
\`\`\`

Xoco works out by itself that \`name\` is text (\`String\`) and \`score\` a whole number (\`Int\`). It also makes sure that a \`val\` never changes.

**Your turn:** the player finds 3 coins. Add them to \`coins\`, so that the program prints \`10\`. Something about the first line has to change too.`,
`val coins = 7
// add 3 here
println(coins)
`, `var coins = 7
coins += 3
println(coins)
`, { out: "10", must: [[/\+/, "Let the program add the coins, and do not only write 10."]] }, "A `val` cannot change. Which word can?"),

L(A, "text", "Values in text", `A \`$\` puts a value inside text. For anything longer than a name, use \`\${...}\`.

\`\`\`xoco
val age = 9
println("I am $age")
println("Next year I am \${age + 1}")
\`\`\`

**Your turn:** print \`Rex is 3 years old, that is 21 in dog years.\` Let the program work out the 21: a dog year counts for 7.`,
`val name = "Rex"
val age = 3
println("...")
`, `val name = "Rex"
val age = 3
println("$name is $age years old, that is \${age * 7} in dog years.")
`, { out: "Rex is 3 years old, that is 21 in dog years.", must: [[/\$\{/, "Use ${...} to work out the 21."]] }, "`${age * 7}` works inside the quotes."),

L(A, "ask", "Ask a question", `\`ask\` shows a question and waits. What the user types comes back as text.

\`\`\`xoco
val color = ask("Your favorite color? ")
println("I like $color too")
\`\`\`

**Your turn:** ask for a name with the question \`Name? \`, and say \`Hi, ...!\` with that name. When you press Check, the IDE types \`Ada\` for you.`,
`val name = ""
println("Hi, $name!")
`, `val name = ask("Name? ")
println("Hi, $name!")
`, { input: "Ada\n", has: "Hi, Ada!" }, "Put `ask(\"Name? \")` where the empty text is."),

L(A, "if", "Choose", `\`if\` does something only when it is true. \`else\` is for all other cases.

\`\`\`xoco
val age = 12
if (age < 4) {
    println("free")
} else if (age < 18) {
    println("half price")
} else {
    println("full price")
}
\`\`\`

Compare with \`==\` (the same), \`!=\` (different), \`<\`, \`>\`, \`<=\` and \`>=\`. \`&&\` means "and", \`||\` means "or".

**Your turn:** print \`warm\` when the temperature is above 20, \`cold\` when it is below 10, and \`fine\` for everything else.`,
`fun feel(degrees: Int) {
    println("fine")
}

fun main() {
    feel(25)
    feel(15)
    feel(3)
}
`, `fun feel(degrees: Int) {
    if (degrees > 20) {
        println("warm")
    } else if (degrees < 10) {
        println("cold")
    } else {
        println("fine")
    }
}

fun main() {
    feel(25)
    feel(15)
    feel(3)
}
`, { out: "warm\nfine\ncold" }, "Start with `if (degrees > 20)`, then `else if`, then `else`."),

L(A, "when", "Many choices", `\`when\` compares one value with many. It gives a value back, so you can put it behind \`=\`.

\`\`\`xoco
val points = 7
val medal = when (points) {
    10 -> "gold"
    7..9 -> "silver"
    else -> "none"
}
println(medal)
\`\`\`

\`7..9\` means from 7 up to and including 9. \`when\` has to have an answer for everything: that is why there is an \`else\`.

**Your turn:** finish \`dayKind\`. Days 1 to 5 are \`"school"\`, 6 and 7 are \`"weekend"\`, anything else is \`"what?"\`.`,
`fun dayKind(day: Int): String = when (day) {
    else -> "what?"
}

fun main() {
    println(dayKind(6))
}
`, `fun dayKind(day: Int): String = when (day) {
    1..5 -> "school"
    6, 7 -> "weekend"
    else -> "what?"
}

fun main() {
    println(dayKind(6))
}
`, { tests: `test "school days" { assert(dayKind(1) == "school" && dayKind(5) == "school", "days 1 and 5 are school days") }
test "the weekend" { assert(dayKind(6) == "weekend" && dayKind(7) == "weekend", "6 and 7 are the weekend") }
test "other numbers" { assert(dayKind(9) == "what?", "9 is not a day") }` }, "You can write several values with a comma: `6, 7 -> ...`."),

L(B, "for", "Count with for", `\`for\` repeats something for every number in a range, or for every item of a list.

\`\`\`xoco
for (i in 1..3) println("round $i")
for (i in 10 downTo 0 step 5) println(i)
repeat(2) { println("hey") }
\`\`\`

**Your turn:** print the table of 4, from \`1 x 4 = 4\` to \`10 x 4 = 40\`, each on its own line.`,
`for (i in 1..3) {
    println("$i")
}
`, `for (i in 1..10) {
    println("$i x 4 = \${i * 4}")
}
`, { out: Array.from({ length: 10 }, (_, i) => `${i + 1} x 4 = ${(i + 1) * 4}`).join("\n"), must: [[/for|repeat|while/, "Use a loop, and not ten lines."]] }, "The range has to be `1..10`, and `${i * 4}` is the answer of each sum."),

L(B, "while", "Repeat while", `\`while\` goes on as long as something is true. Use it when you do not know how often that will be.

\`\`\`xoco
var n = 1
while (n < 100) n *= 2
println(n)
\`\`\`

\`break\` leaves a loop at once. \`continue\` skips to the next round.

**Your turn:** you have 100 euros, and spend 30 every week. Count the weeks until you cannot pay 30 any more. The answer is \`3 weeks, 10 left\`.`,
`var money = 100
var weeks = 0
// repeat here
println("$weeks weeks, $money left")
`, `var money = 100
var weeks = 0
while (money >= 30) {
    money -= 30
    weeks++
}
println("$weeks weeks, $money left")
`, { out: "3 weeks, 10 left", must: [[/while|for|repeat/, "Use a loop."]] }, "Go on as long as `money >= 30`."),

L(B, "fizz", "Fizz buzz", `\`%\` gives what is left after dividing: \`7 % 3\` is 1. If nothing is left, a number can be divided.

\`\`\`xoco
for (i in 1..6) {
    if (i % 2 == 0) println("$i is even")
}
\`\`\`

**Your turn:** a famous puzzle. Print the numbers from 1 to 15. But print \`fizz\` instead when a number can be divided by 3, \`buzz\` when it can be divided by 5, and \`fizzbuzz\` when it can be divided by both.`,
`for (i in 1..15) {
    println(i)
}
`, `for (i in 1..15) {
    if (i % 15 == 0) {
        println("fizzbuzz")
    } else if (i % 3 == 0) {
        println("fizz")
    } else if (i % 5 == 0) {
        println("buzz")
    } else {
        println(i)
    }
}
`, { out: "1\n2\nfizz\n4\nbuzz\nfizz\n7\n8\nfizz\nbuzz\n11\nfizz\n13\n14\nfizzbuzz" }, "Look at the hardest case first: a number that 3 and 5 both divide can be divided by 15."),

L(C, "fun", "Your first function", `A function is a piece of program with a name. It takes values, and can give one back with \`return\`.

\`\`\`xoco
fun add(a: Int, b: Int): Int {
    return a + b
}

fun main() {
    println(add(2, 3))
}
\`\`\`

Behind each name stands its type. The type after the \`)\` is what comes back. Once there is a \`main\`, the program starts there.

**Your turn:** write a function \`area\` that takes a \`width\` and a \`height\`, both \`Int\`, and gives back the area.`,
`// write area here

fun main() {
    println("Now press Check")
}
`, `fun area(width: Int, height: Int): Int {
    return width * height
}

fun main() {
    println(area(3, 4))
}
`, { tests: `test "3 by 4" { assert(area(3, 4) == 12, "area(3, 4) has to be 12") }
test "nothing" { assert(area(0, 9) == 0, "area(0, 9) has to be 0") }` }, "It looks just like `add`, with `*`."),

L(C, "short", "Short functions", `If a function only works out one value, \`=\` is enough. A parameter can have a usual value, and you may name the values that you give.

\`\`\`xoco
fun greet(name: String, word: String = "Hello") = "$word, $name!"

fun main() {
    println(greet("Bob"))
    println(greet("Bob", word = "Bye"))
}
\`\`\`

**Your turn:** write \`price(tickets, each)\`. It gives the total, both are \`Int\`, and a ticket usually costs 12.`,
`fun main() {
    // println(price(2))
}
`, `fun price(tickets: Int, each: Int = 12): Int = tickets * each

fun main() {
    println(price(2))
}
`, { tests: `test "the usual price" { assert(price(2) == 24, "two tickets are 24") }
test "another price" { assert(price(3, each = 5) == 15, "three tickets of 5 are 15") }` }, "`each: Int = 12` gives it a usual value."),

L(C, "text-fun", "Work with text", `Text can do a lot by itself. Type a point behind it, and the IDE shows the list.

\`\`\`xoco
val t = "Chocolate"
println(t.size)
println(t.uppercase())
println(t.replace("late", "nut"))
println(t[0], t[0..3])
for (c in t) print("$c.")
\`\`\`

**Your turn:** write \`isPalindrome(word)\`: is a word the same backwards? Capital letters do not count, so \`Anna\` is one too.`,
`fun isPalindrome(word: String): Bool = false

fun main() {
    println(isPalindrome("Anna"))
}
`, `fun isPalindrome(word: String): Bool {
    val w = word.lowercase()
    return w == w.reversed()
}

fun main() {
    println(isPalindrome("Anna"))
}
`, { tests: `test "Anna" { assert(isPalindrome("Anna"), "Anna is the same backwards") }
test "level" { assert(isPalindrome("level"), "level is the same backwards") }
test "chocolate" { assert(!isPalindrome("chocolate"), "chocolate is not") }` }, "Look for `lowercase()` and `reversed()`."),

L(D, "list", "Lists", `A list holds values in order. Counting starts at 0, and \`-1\` is the last one.

\`\`\`xoco
var animals = ["cat", "dog"]
animals.add("owl")
println(animals[0], animals[-1], animals.size)
for (a in animals) println(a)
\`\`\`

**Your turn:** write \`longest(words)\`, which gives the longest word of a list. The list is never empty.`,
`fun longest(words: List<String>): String {
    var best = ""
    // look at every word
    return best
}

fun main() {
    println(longest(["fig", "banana", "pear"]))
}
`, `fun longest(words: List<String>): String {
    var best = ""
    for (w in words) {
        if (w.size > best.size) best = w
    }
    return best
}

fun main() {
    println(longest(["fig", "banana", "pear"]))
}
`, { tests: `test "in the middle" { assert(longest(["fig", "banana", "pear"]) == "banana", "the longest is banana") }
test "only one" { assert(longest(["x"]) == "x", "with one word, it is that one") }` }, "Keep the best one so far, and replace it whenever `w.size > best.size`."),

L(D, "lambda", "Whole lists at once", `Between \`{ }\` you hand a small piece of code to a function. \`it\` is the value it works on.

\`\`\`xoco
val n = [4, 8, 15, 16]
println(n.filter { it % 2 == 0 })
println(n.map { it * 10 })
println(n.sum(), n.any { it > 10 })
println(["pear", "fig"].sortedBy { it.size })
\`\`\`

**Your turn:** \`shout(words)\` gives back only the words of more than 3 letters, in capitals.`,
`fun shout(words: List<String>): List<String> {
    return []
}

fun main() {
    println(shout(["hey", "hello", "you", "there"]))
}
`, `fun shout(words: List<String>): List<String> {
    return words.filter { it.size > 3 }.map { it.uppercase() }
}

fun main() {
    println(shout(["hey", "hello", "you", "there"]))
}
`, { tests: `test "long words, in capitals" { assert(shout(["hey", "hello", "you", "there"]) == ["HELLO", "THERE"], "it should be HELLO and THERE") }
test "no words" { assert(shout(["a"]).isEmpty(), "short words are left out") }` }, "First `filter`, then `map`, one behind the other."),

L(D, "build", "Build a list in one line", `You can write how a list is made, the way it is done in Python:

\`\`\`xoco
println([n * n for n in 1..5])
println([n for n in 1..20 if n % 5 == 0])
println([(x, y) for x in 1..2 for y in 1..2])
\`\`\`

**Your turn:** \`dividers(n)\` gives all numbers from 1 to n that divide n. For 12 that is \`[1, 2, 3, 4, 6, 12]\`.`,
`fun dividers(n: Int): List<Int> = []

fun main() {
    println(dividers(12))
}
`, `fun dividers(n: Int): List<Int> = [d for d in 1..n if n % d == 0]

fun main() {
    println(dividers(12))
}
`, { tests: `test "12" { assert(dividers(12) == [1, 2, 3, 4, 6, 12], "12 has six dividers") }
test "7" { assert(dividers(7) == [1, 7], "7 has only 1 and 7") }` }, "`[d for d in 1..n if ...]`"),

L(D, "map", "Maps", `A map finds a value by its key, like a phone book.

\`\`\`xoco
var ages = ["Ann": 9, "Bo": 11]
ages["Cy"] = 8
for ((name, age) in ages) println("$name is $age")
println("Ann" in ages)
println(ages["Zed"] ?: 0)
\`\`\`

The last line needs the \`?:\`, because Zed is not in the map. It means "or else".

**Your turn:** \`count(word)\` tells how often each letter is in a word.`,
`fun count(word: String): Map<Char, Int> {
    var result: Map<Char, Int> = [:]
    for (c in word) {
        // one more of this letter
    }
    return result
}

fun main() {
    println(count("cocoa"))
}
`, `fun count(word: String): Map<Char, Int> {
    var result: Map<Char, Int> = [:]
    for (c in word) {
        result[c] = (result[c] ?: 0) + 1
    }
    return result
}

fun main() {
    println(count("cocoa"))
}
`, { tests: `test "cocoa" {
    val c = count("cocoa")
    assert(c['c'] == 2, "there are 2 c's")
    assert(c['o'] == 2, "there are 2 o's")
    assert(c['a'] == 1, "there is 1 a")
}` }, "The old number is `result[c] ?: 0`."),

L(E, "null", "Something may be missing", `A \`?\` behind a type means that there may be nothing: \`null\`. Xoco does not let you forget it.

\`\`\`xoco
val names = ["Ann", "Bo"]
val first = names.first()        // String?
println(first?.uppercase())      // only if it is there
println(first ?: "nobody")       // or else
if (first != null) println(first.size)
\`\`\`

After \`!= null\`, Xoco knows that there is a value.

**Your turn:** \`initial(name)\` gives the first letter with a point, such as \`A.\`. Without a name it gives \`?\`.`,
`fun initial(name: String?): String {
    return "?"
}

fun main() {
    println(initial("Ann"))
    println(initial(null))
}
`, `fun initial(name: String?): String {
    if (name == null) return "?"
    return "\${name[0]}."
}

fun main() {
    println(initial("Ann"))
    println(initial(null))
}
`, { tests: `test "a name" { assert(initial("Ann") == "A.", "Ann gives A.") }
test "no name" { assert(initial(null) == "?", "null gives a question mark") }` }, "First `if (name == null) return \"?\"`. After that line, `name` is certain."),

L(E, "numbers", "From text to number", `What people type is text. \`toInt()\` makes a number of it, or \`null\` if it is not one.

\`\`\`xoco
println("42".toInt())
println("4 2".toInt())
val n = "12".toInt() ?: 0
println(n + 1)
\`\`\`

**Your turn:** \`total(line)\` adds the numbers in a line such as \`"3, 5, 8"\`. What is not a number counts as 0. \`split(",")\` cuts text in pieces, and \`trim()\` takes the spaces off.`,
`fun total(line: String): Int = 0

fun main() {
    println(total("3, 5, 8"))
}
`, `fun total(line: String): Int = line.split(",").sumOf { it.trim().toInt() ?: 0 }

fun main() {
    println(total("3, 5, 8"))
}
`, { tests: `test "three numbers" { assert(total("3, 5, 8") == 16, "3, 5, 8 is 16") }
test "something else" { assert(total("1, two, 3") == 4, "two is not a number, so it counts as 0") }` }, "`sumOf { ... }` adds up what the block gives for each piece."),

L(F, "class", "A class", `A class is a new kind of thing. Between \`( )\` stands what you need to make one. It has values, and functions that belong to it.

\`\`\`xoco
class Dog(name: String, age: Int) {
    val human: Int = age * 7
    fun describe(): String = "$name is like a person of $human"
}

fun main() {
    val rex = Dog("Rex", 3)
    println(rex.name)
    println(rex.describe())
}
\`\`\`

**Your turn:** make a class \`Box\` with a \`width\`, a \`height\` and a \`depth\` (all \`Int\`), and a function \`volume()\`.`,
`// write Box here

fun main() {
    // println(Box(2, 3, 4).volume())
}
`, `class Box(width: Int, height: Int, depth: Int) {
    fun volume(): Int = width * height * depth
}

fun main() {
    println(Box(2, 3, 4).volume())
}
`, { tests: `test "the volume" { assert(Box(2, 3, 4).volume() == 24, "2 x 3 x 4 is 24") }
test "the sides" { assert(Box(2, 3, 4).depth == 4, "the last one is the depth") }` }, "`class Box(width: Int, ...) { fun volume(): Int = ... }`"),

L(F, "mut", "Objects that change", `A field that can change is a \`var\`. A function that changes its object says so: \`mut fun\`. So you see at once what a call can do.

\`\`\`xoco
class Lamp {
    var on = false
    mut fun press() { on = !on }
}

fun main() {
    var lamp = Lamp()
    lamp.press()
    println(lamp.on)
}
\`\`\`

**Your turn:** make a class \`Piggy\` with \`var cents = 0\`. \`put(n)\` adds money. \`take(n)\` takes it out and gives back \`true\`, but if there is too little, it changes nothing and gives back \`false\`.`,
`class Piggy {
    var cents = 0
}

fun main() {
    var p = Piggy()
    println(p.cents)
}
`, `class Piggy {
    var cents = 0

    mut fun put(n: Int) {
        cents += n
    }

    mut fun take(n: Int): Bool {
        if (n > cents) return false
        cents -= n
        return true
    }
}

fun main() {
    var p = Piggy()
    p.put(50)
    println(p.take(20), p.cents)
}
`, { tests: `test "put and take" {
    var p = Piggy()
    p.put(50)
    assert(p.take(20), "there is enough")
    assert(p.cents == 30, "30 should be left")
}
test "too much" {
    var p = Piggy()
    p.put(5)
    assert(!p.take(6), "there is too little")
    assert(p.cents == 5, "nothing should change")
}` }, "Both are `mut fun`. `take` has `: Bool` behind it."),

L(F, "data", "Plain facts", `A \`data class\` is for facts that belong together. It can be printed, compared and copied by itself.

\`\`\`xoco
data class Point(x: Int, y: Int)

fun main() {
    val p = Point(1, 2)
    println(p)
    println(p == Point(1, 2))
    println(p.copy(y = 9))
}
\`\`\`

**Your turn:** make a data class \`Book\` with a \`title\` and a number of \`pages\`. \`thickest(books)\` gives the title of the book with the most pages. The list is never empty.`,
`fun main() {
}
`, `data class Book(title: String, pages: Int)

fun thickest(books: List<Book>): String {
    var best = Book("", 0)
    for (b in books) if (b.pages > best.pages) best = b
    return best.title
}

fun main() {
    println(thickest([Book("Momo", 300), Book("Matilda", 240)]))
}
`, { tests: `test "the thickest" { assert(thickest([Book("Matilda", 240), Book("Momo", 300), Book("Max", 20)]) == "Momo", "Momo has the most pages") }
test "equality" { assert(Book("A", 1) == Book("A", 1), "make it a data class") }` }, "`data class Book(title: String, pages: Int)`. Then it is like the longest word."),

L(F, "enum", "One of a few", `An \`enum\` has a fixed number of cases. Each can carry values. \`when\` takes them apart, and tells you if you forget one.

\`\`\`xoco
enum Shape {
    Circle(radius: Float)
    Square(side: Float)
}

fun area(s: Shape): Float = when (s) {
    Circle(r) -> 3.14 * r * r
    Square(side) -> side * side
}

fun main() { println(area(Shape.Square(3.0))) }
\`\`\`

**Your turn:** a robot understands \`Forward(steps: Int)\`, \`Back(steps: Int)\` and \`Stop\`. Make the enum \`Order\`, and a function \`move(order)\` that gives how far the robot goes: forward counts up, back is below zero, and stop is 0.`,
`fun main() {
}
`, `enum Order {
    Forward(steps: Int)
    Back(steps: Int)
    Stop
}

fun move(order: Order): Int = when (order) {
    Forward(n) -> n
    Back(n) -> -n
    Stop -> 0
}

fun main() {
    println(move(Order.Forward(3)))
}
`, { tests: `test "forward" { assert(move(Order.Forward(3)) == 3, "forward 3 is 3") }
test "back" { assert(move(Order.Back(2)) == -2, "back 2 is -2") }
test "stop" { assert(move(Order.Stop) == 0, "stop is 0") }` }, "In `when (order)`, write `Forward(n) -> n`."),

L(F, "interface", "A promise", `An \`interface\` is a promise about what something can do. Different classes can keep it, and one list can hold them all.

\`\`\`xoco
interface Speaker {
    fun sound(): String
}

class Cat : Speaker { fun sound(): String = "meow" }
class Robot(id: Int) : Speaker { fun sound(): String = "beep $id" }

fun main() {
    val all: List<Speaker> = [Cat(), Robot(7)]
    for (s in all) println(s.sound())
}
\`\`\`

**Your turn:** make the interface \`Vehicle\` with a function \`wheels()\` that gives an \`Int\`, and the classes \`Car\` (4) and \`Bike\` (2). \`count(vehicles)\` adds up all wheels.`,
`fun main() {
}
`, `interface Vehicle {
    fun wheels(): Int
}

class Car : Vehicle { fun wheels(): Int = 4 }
class Bike : Vehicle { fun wheels(): Int = 2 }

fun count(vehicles: List<Vehicle>): Int = vehicles.sumOf { it.wheels() }

fun main() {
    println(count([Car(), Bike()]))
}
`, { tests: `test "all wheels" {
    val street: List<Vehicle> = [Car(), Bike(), Bike()]
    assert(count(street) == 8, "a car and two bikes have 8 wheels")
}` }, "`fun count(vehicles: List<Vehicle>): Int = vehicles.sumOf { ... }`"),

L(F, "extend", "Build on another class", `A class can continue another one, as in Java. It gets everything of its parent, and can \`override\` what it does differently. \`super\` is the parent's own version.

\`\`\`xoco
abstract class Animal(name: String) {
    abstract fun sound(): String
    fun speak(): String = "$name says \${sound()}"
}

class Cow(name: String) : Animal(name) {
    override fun sound(): String = "moo"
}

fun main() { println(Cow("Bella").speak()) }
\`\`\`

\`abstract\` means that each child has to fill it in.

**Your turn:** make \`Duck\`, which says \`quack\`, and \`LoudDuck\`, a child of \`Duck\` whose \`speak()\` is the parent's version with \`!!\` behind it.`,
`abstract class Animal(name: String) {
    abstract fun sound(): String
    fun speak(): String = "$name says \${sound()}"
}

fun main() {
}
`, `abstract class Animal(name: String) {
    abstract fun sound(): String
    fun speak(): String = "$name says \${sound()}"
}

class Duck(name: String) : Animal(name) {
    override fun sound(): String = "quack"
}

class LoudDuck(name: String) : Duck(name) {
    override fun speak(): String = super.speak() + "!!"
}

fun main() {
    println(LoudDuck("Don").speak())
}
`, { tests: `test "a duck" { assert(Duck("Don").speak() == "Don says quack", "Don says quack") }
test "a loud duck" { assert(LoudDuck("Don").speak() == "Don says quack!!", "with two exclamation marks") }
test "family" {
    val a: Animal = LoudDuck("Don")
    assert(a is Duck, "a LoudDuck is a Duck too")
}` }, "`class LoudDuck(name: String) : Duck(name)`, and in it `super.speak() + \"!!\"`."),

L(F, "add-on", "Add to what is there", `You can give a type that already exists a new function. Inside, \`this\` is the value.

\`\`\`xoco
fun String.shout(): String = this.uppercase() + "!"

fun main() { println("hey".shout()) }
\`\`\`

**Your turn:** give \`Int\` a function \`isPrime()\`. A prime number is larger than 1, and only 1 and itself divide it.`,
`fun Int.isPrime(): Bool = false

fun main() {
    println([n for n in 1..30 if n.isPrime()])
}
`, `fun Int.isPrime(): Bool {
    if (this < 2) return false
    for (d in 2..<this) {
        if (this % d == 0) return false
    }
    return true
}

fun main() {
    println([n for n in 1..30 if n.isPrime()])
}
`, { tests: `test "primes" { assert([n for n in 1..12 if n.isPrime()] == [2, 3, 5, 7, 11], "up to 12 they are 2, 3, 5, 7 and 11") }
test "1 is not" { assert(!1.isPrime(), "1 is not a prime number") }` }, "Try every `d in 2..<this`. If one divides it, give back `false`."),

L(G, "own", "Look, change, or give away", `This is the special idea of Xoco. **Every list and object has one owner.** That is why Xoco needs no garbage collector, and why nobody can change your things behind your back.

Think of a toy. You can let somebody look at it, let them change it, or give it away:

\`\`\`xoco
fun look(toys: List<String>) { println(toys.size) }
fun paint(mut toys: List<String>) { toys.add("red paint") }
fun keep(own toys: List<String>) { println("mine: $toys") }

fun main() {
    var toys = ["car"]
    look(toys)
    paint(mut toys)
    keep(own toys)
}
\`\`\`

You see it at the call too: \`mut toys\` can change it.

**Your turn:** \`addGuest\` should add a name to the list of the caller, but only if it is not in there yet.`,
`fun addGuest(guests: List<String>, name: String) {
}

fun main() {
    var guests = ["Ann"]
    addGuest(guests, "Bo")
    addGuest(guests, "Ann")
    println(guests)
}
`, `fun addGuest(mut guests: List<String>, name: String) {
    if (name !in guests) guests.add(name)
}

fun main() {
    var guests = ["Ann"]
    addGuest(mut guests, "Bo")
    addGuest(mut guests, "Ann")
    println(guests)
}
`, { out: `["Ann", "Bo"]`, must: [[/mut guests\s*:/, "The function has to say that it changes the list: mut guests."]] }, "Write `mut` before the parameter, and also at both calls."),

L(G, "move", "Given away", `If you give a list to somebody else, it is not yours any more. Xoco finds that before the program runs:

\`\`\`xoco-error
val toys = ["car"]
val hers = toys      // given away
println(toys)        // a mistake
\`\`\`

If you both need one, make a copy: \`toys.clone()\`. Numbers, text and data classes of plain values are copied by themselves.

**Your turn:** this program has that mistake. Repair it, so that it prints \`["car"]\` and then \`["car", "doll"]\`.`,
`fun main() {
    val mine = ["car"]
    var hers = mine
    hers.add("doll")
    println(mine)
    println(hers)
}
`, `fun main() {
    val mine = ["car"]
    var hers = mine.clone()
    hers.add("doll")
    println(mine)
    println(hers)
}
`, { out: `["car"]\n["car", "doll"]`, must: [[/clone/, "Use clone() to make a copy."]] }, "The light bulb (Alt+Enter) can do this one for you."),

L(H, "throws", "Say that it can fail", `A function that can fail says so with \`throws\`. \`throw\` stops it with a reason.

\`\`\`xoco
fun half(n: Int): Int throws String {
    if (n % 2 != 0) throw "$n is odd"
    return n / 2
}

fun main() {
    println(try { half(5) } catch (e) { 0 })
}
\`\`\`

Whoever calls it has to do something about it. You cannot forget it.

**Your turn:** \`share(sweets, children)\` gives how many each child gets. Without children, it throws the text \`nobody here\`.`,
`fun share(sweets: Int, children: Int): Int = sweets / children

fun main() {
    println(share(12, 3))
}
`, `fun share(sweets: Int, children: Int): Int throws String {
    if (children == 0) throw "nobody here"
    return sweets / children
}

fun main() {
    println(try { share(12, 3) } catch (e) { 0 })
}
`, { tests: `test "12 for 3" { assert((try { share(12, 3) } catch (e: String) { -1 }) == 4, "each gets 4") }
test "nobody" {
    var said = ""
    try { println(share(5, 0)) } catch (e: String) { said = e }
    assert(said == "nobody here", "it should throw: nobody here")
}` }, "Behind the `Int` that comes back, write `throws String`. In `main` you then need `try`."),

L(H, "catch", "Go on after a problem", `\`try\` tries something, and \`catch\` says what to do if it fails. \`finally\` runs always.

\`\`\`xoco
try {
    println(try readFile("diary.txt"))
} catch (e) {
    println("No diary: $e")
} finally {
    println("done")
}
\`\`\`

\`try f()\` without a \`catch\` hands the problem on to whoever called you.

**Your turn:** \`sum(texts)\` adds up all good numbers with \`parse\`, and prints \`skipped: ...\` with the reason for each bad one.`,
`fun parse(text: String): Int throws String {
    val n = text.toInt()
    if (n == null) throw "$text is not a number"
    return n
}

fun sum(texts: List<String>): Int {
    var total = 0
    for (t in texts) {
        // add parse(t), or print why not
    }
    return total
}

fun main() {
    println(sum(["1", "two", "3"]))
}
`, `fun parse(text: String): Int throws String {
    val n = text.toInt()
    if (n == null) throw "$text is not a number"
    return n
}

fun sum(texts: List<String>): Int {
    var total = 0
    for (t in texts) {
        try {
            total += parse(t)
        } catch (e) {
            println("skipped: $e")
        }
    }
    return total
}

fun main() {
    println(sum(["1", "two", "3"]))
}
`, { out: "skipped: two is not a number\n4" }, "Put `try { ... } catch (e) { ... }` inside the loop."),

L(I, "tests", "Test your own code", `A \`test\` checks a piece of your program. All tests run with one button, and you see at once what broke. Write them next to your code, or in a file of their own.

\`\`\`xoco
fun double(n: Int) = n * 2

test "double works" {
    assert(double(4) == 8)
    assert(double(0) == 0, "zero stays zero")
}
\`\`\`

**Your turn:** \`isLeap\` has a mistake: a year such as 1900 is not a leap year, but 2000 is. Repair it, and add a test for 1900.

The rule: a year is a leap year if 4 divides it, except when 100 divides it; but if 400 divides it, it is one after all.`,
`fun isLeap(year: Int): Bool = year % 4 == 0

test "usual years" {
    assert(isLeap(2024))
    assert(!isLeap(2023))
}
`, `fun isLeap(year: Int): Bool = year % 400 == 0 || (year % 4 == 0 && year % 100 != 0)

test "usual years" {
    assert(isLeap(2024))
    assert(!isLeap(2023))
}

test "whole centuries" {
    assert(!isLeap(1900))
    assert(isLeap(2000))
}
`, { tests: `test "1900 is not one" { assert(!isLeap(1900), "100 divides 1900, and 400 does not") }
test "2000 is one" { assert(isLeap(2000), "400 divides 2000") }`, must: [[/1900/, "Add a test for the year 1900 as well."]] }, "`||` means or, `&&` means and."),

L(I, "generic", "For every type", `Sometimes it does not matter what is in a list. \`<T>\` stands for "any type", and the caller fills it in.

\`\`\`xoco
class Stack<T> {
    private var items: List<T> = []
    mut fun push(own item: T) { items.add(item) }
    mut fun pop(): T? = items.removeLast()
    val size: Int get() = items.size
}

fun main() {
    var s = Stack<Int>()
    s.push(1)
    s.push(2)
    println(s.pop(), s.size)
}
\`\`\`

**Your turn:** write \`countSame\`: how often is a value in a list? It should work for every type that can be compared: \`fun <T: Comparable> countSame(list: List<T>, value: T): Int\`.`,
`fun main() {
    // println(countSame([1, 2, 1], 1))
}
`, `fun <T: Comparable> countSame(list: List<T>, value: T): Int {
    var n = 0
    for (x in list) if (x == value) n++
    return n
}

fun main() {
    println(countSame([1, 2, 1], 1))
}
`, { tests: `test "numbers" { assert(countSame([1, 2, 1], 1) == 2, "1 is in it twice") }
test "text" { assert(countSame(["a", "b"], "c") == 0, "c is not in it") }` }, "Go through the list and count with `if (x == value) n++`."),

L(I, "spawn", "Many things at once", `\`spawn\` starts work that runs at the same time. \`wait()\` gives you its result.

\`\`\`xoco
fun slow(n: Int): Int {
    sleep(100)
    return n * 10
}

fun main() {
    val tasks = [spawn { slow(n) } for n in 1..3]
    println(tasks.map { it.wait() })
}
\`\`\`

All three wait together, so it takes 100 milliseconds and not 300. A value that several tasks change goes into a \`Shared\`: only one can use it at a time.

**Your turn:** make this program faster. All 10 pages should be fetched at the same time.`,
`fun fetch(page: Int): Int {
    sleep(60)
    return page * page
}

fun main() {
    val from = clock()
    val sizes = [fetch(n) for n in 1..10]
    println(sizes.sum())
    println(clock() - from < 0.4 ? "fast" : "slow")
}
`, `fun fetch(page: Int): Int {
    sleep(60)
    return page * page
}

fun main() {
    val from = clock()
    val tasks = [spawn { fetch(n) } for n in 1..10]
    val sizes = tasks.map { it.wait() }
    println(sizes.sum())
    println(clock() - from < 0.4 ? "fast" : "slow")
}
`, { out: "385\nfast" }, "First a list of tasks with `spawn { ... }`, and only then `wait()` for all."),

L(I, "yield", "One value at a time", `A function with \`yield\` hands out a value and waits until somebody wants the next one. So it never works too much, and it may even have no end. It gives a \`Channel\`.

\`\`\`xoco
fun countdown(from: Int): Channel<Int> {
    for (n in from downTo 1) yield n
}

fun main() {
    for (n in countdown(3)) println(n)
}
\`\`\`

**Your turn:** write \`fib()\`. It hands out the numbers 1, 1, 2, 3, 5, 8 and so on, without an end: each one is the sum of the two before it.`,
`fun fib(): Channel<Int> {
    yield 1
}

fun main() {
    for (n in fib()) {
        if (n > 50) break
        println(n)
    }
}
`, `fun fib(): Channel<Int> {
    var a = 1
    var b = 1
    while (true) {
        yield a
        val next = a + b
        a = b
        b = next
    }
}

fun main() {
    for (n in fib()) {
        if (n > 50) break
        println(n)
    }
}
`, { out: "1\n1\n2\n3\n5\n8\n13\n21\n34" }, "Remember two numbers, `a` and `b`. In a `while (true)`: `yield a`, then move both one step on."),

L(I, "shop", "Put it all together", `The last one uses most of what you know. A shop has things with a price and a number in stock.

**Your turn:** finish \`Shop\`.

- \`add(name, price, count)\` puts something in the shop. If it is already there, only the count goes up.
- \`buy(name, count)\` takes it out and gives back what it costs. It throws \`"no ..."\` with the name if the shop does not have it, and \`"only ... left"\` with the number if there is too little.
- \`value()\` is what everything in the shop is worth together.

Take your time, and press Check as often as you like. When you are done, you know Xoco.`,
`class Item(price: Int, var count: Int)

class Shop {
    private var items: Map<String, Item> = [:]

    mut fun add(name: String, price: Int, count: Int) {
    }

    mut fun buy(name: String, count: Int): Int throws String {
        throw "no $name"
    }

    fun value(): Int = 0
}

fun main() {
    var shop = Shop()
    shop.add("pen", 2, 10)
    println(shop.value())
}
`, `class Item(price: Int, var count: Int)

class Shop {
    private var items: Map<String, Item> = [:]

    mut fun add(name: String, price: Int, count: Int) {
        if (name in items) {
            items[name]!!.count += count
        } else {
            items[name] = Item(price, count)
        }
    }

    mut fun buy(name: String, count: Int): Int throws String {
        if (name !in items) throw "no $name"
        val left = items[name]!!.count
        if (left < count) throw "only $left left"
        items[name]!!.count -= count
        return items[name]!!.price * count
    }

    fun value(): Int {
        var total = 0
        for ((_, item) in items) total += item.price * item.count
        return total
    }
}

fun main() {
    var shop = Shop()
    shop.add("pen", 2, 10)
    println(shop.value())
}
`, { tests: `test "adding" {
    var s = Shop()
    s.add("pen", 2, 10)
    s.add("book", 9, 1)
    s.add("pen", 2, 5)
    assert(s.value() == 39, "15 pens of 2 and a book of 9 are worth 39")
}
test "buying" {
    var s = Shop()
    s.add("pen", 2, 10)
    assert((try { s.buy("pen", 3) } catch (e: String) { -1 }) == 6, "three pens cost 6")
    assert(s.value() == 14, "seven pens are left")
}
test "problems" {
    var s = Shop()
    s.add("pen", 2, 1)
    assert((try { "\${s.buy("cake", 1)}" } catch (e: String) { e }) == "no cake", "it should throw: no cake")
    assert((try { "\${s.buy("pen", 4)}" } catch (e: String) { e }) == "only 1 left", "it should throw: only 1 left")
}` }, "`items[name]!!` is the item once you know that it is there."),
];
