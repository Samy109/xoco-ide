// The course. Each lesson: a text, a program to finish, and how the answer is checked:
// `out` is what it should print, `tests` are Xoco tests, `must` are things the code has to have.
const L = (part, id, title, text, code, answer, check, hint) => ({ part, id, title, text, code, answer, hint, ...check });
const A = "First steps", B = "Repeating", C = "Functions", D = "Lists and maps", E = "Maybe nothing", F = "Your own types", G = "Who owns it?", H = "When things go wrong", I = "Bigger programs";
import { more } from "./project.js";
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
`function feel(degrees: Int) {
    println("fine")
}

function main() {
    feel(25)
    feel(15)
    feel(3)
}
`, `function feel(degrees: Int) {
    if (degrees > 20) {
        println("warm")
    } else if (degrees < 10) {
        println("cold")
    } else {
        println("fine")
    }
}

function main() {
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
`function dayKind(day: Int): String = when (day) {
    else -> "what?"
}

function main() {
    println(dayKind(6))
}
`, `function dayKind(day: Int): String = when (day) {
    1..5 -> "school"
    6, 7 -> "weekend"
    else -> "what?"
}

function main() {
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

L(B, "steps", "Count your own way", `\`i++\` adds one to a number, and \`i--\` takes one away. The longer \`for\` has three parts: where it starts, how long it goes on, and what happens after each round.

\`\`\`xoco
for (int i = 10; i > 0; i -= 3) {
    print("$i ")
}
println("go!")
\`\`\`

As part of a longer line, \`i++\` gives the old number and \`++i\` the new one:

\`\`\`xoco
var n = 5
println(n++)   // 5
println(n)     // 6
println(++n)   // 7
\`\`\`

**Your turn:** two rockets start at 0 and 20 and fly towards each other, one step at a time. Print the place of both in each round, such as \`0 20\`, for as long as the first is below the second by at least 16. The loop can carry two variables: \`int a = 0, b = 20\`.`,
`for (int a = 0, b = 20; b - a >= 16; a++) {
    println("$a $b")
}
`, `for (int a = 0, b = 20; b - a >= 16; a++, b--) {
    println("$a $b")
}
`, { out: "0 20\n1 19\n2 18" }, `Two things happen after each round. Write a comma between them: \`a++, b--\`.`),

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
function add(a: Int, b: Int): Int {
    return a + b
}

function main() {
    println(add(2, 3))
}
\`\`\`

Behind each name stands its type. The type after the \`)\` is what comes back. Once there is a \`main\`, the program starts there.

**Your turn:** write a function \`area\` that takes a \`width\` and a \`height\`, both \`Int\`, and gives back the area.`,
`// write area here

function main() {
    println("Now press Check")
}
`, `function area(width: Int, height: Int): Int {
    return width * height
}

function main() {
    println(area(3, 4))
}
`, { tests: `test "3 by 4" { assert(area(3, 4) == 12, "area(3, 4) has to be 12") }
test "nothing" { assert(area(0, 9) == 0, "area(0, 9) has to be 0") }` }, "It looks just like `add`, with `*`."),

L(C, "short", "Short functions", `If a function only works out one value, \`=\` is enough. A parameter can have a usual value, and you may name the values that you give.

\`\`\`xoco
function greet(name: String, word: String = "Hello") = "$word, $name!"

function main() {
    println(greet("Bob"))
    println(greet("Bob", word = "Bye"))
}
\`\`\`

**Your turn:** write \`price(tickets, each)\`. It gives the total, both are \`Int\`, and a ticket usually costs 12.`,
`function main() {
    // println(price(2))
}
`, `function price(tickets: Int, each: Int = 12): Int = tickets * each

function main() {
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
`function isPalindrome(word: String): Bool = false

function main() {
    println(isPalindrome("Anna"))
}
`, `function isPalindrome(word: String): Bool {
    val w = word.lowercase()
    return w == w.reversed()
}

function main() {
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
`function longest(words: List<String>): String {
    var best = ""
    // look at every word
    return best
}

function main() {
    println(longest(["fig", "banana", "pear"]))
}
`, `function longest(words: List<String>): String {
    var best = ""
    for (w in words) {
        if (w.size > best.size) best = w
    }
    return best
}

function main() {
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
`function shout(words: List<String>): List<String> {
    return []
}

function main() {
    println(shout(["hey", "hello", "you", "there"]))
}
`, `function shout(words: List<String>): List<String> {
    return words.filter { it.size > 3 }.map { it.uppercase() }
}

function main() {
    println(shout(["hey", "hello", "you", "there"]))
}
`, { tests: `test "long words, in capitals" { assert(shout(["hey", "hello", "you", "there"]) == ["HELLO", "THERE"], "it should be HELLO and THERE") }
test "no words" { assert(shout(["a"]).isEmpty(), "short words are left out") }` }, "First `filter`, then `map`, one behind the other."),

L(D, "sort", "Sort your own way", `\`sorted()\` puts numbers and words in order. \`sortedBy\` says what to look at. \`sortedWith\` gets two items and answers with a number: below zero if the first comes first, above zero if the second does.

\`\`\`xoco
val words = ["pear", "fig", "banana"]
println(words.sorted())
println(words.sortedBy { it.size })
println(words.sortedWith { a, b -> b.size - a.size })
\`\`\`

If a function does exactly what you need, \`::\` hands it over by its name:

\`\`\`xoco
println(["a", "b"].map(String::uppercase))
\`\`\`

**Your turn:** write \`ranking\`, which gives the scores from high to low.`,
`function ranking(scores: List<Int>): List<Int> = scores.sorted()

function main() {
    println(ranking([30, 50, 40]))
}
`, `function ranking(scores: List<Int>): List<Int> = scores.sortedWith { a, b -> b - a }

function main() {
    println(ranking([30, 50, 40]))
}
`, { tests: `test "from high to low" { assert(ranking([30, 50, 40]) == [50, 40, 30], "30, 50, 40 should become 50, 40, 30") }
test "nothing" { assert(ranking([]) == [], "an empty list stays empty") }` }, `\`scores.sortedWith { a, b -> b - a }\``),

L(D, "build", "Build a list in one line", `You can write how a list is made, the way it is done in Python:

\`\`\`xoco
println([n * n for n in 1..5])
println([n for n in 1..20 if n % 5 == 0])
println([(x, y) for x in 1..2 for y in 1..2])
\`\`\`

**Your turn:** \`dividers(n)\` gives all numbers from 1 to n that divide n. For 12 that is \`[1, 2, 3, 4, 6, 12]\`.`,
`function dividers(n: Int): List<Int> = []

function main() {
    println(dividers(12))
}
`, `function dividers(n: Int): List<Int> = [d for d in 1..n if n % d == 0]

function main() {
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
`function count(word: String): Map<Char, Int> {
    var result: Map<Char, Int> = [:]
    for (c in word) {
        // one more of this letter
    }
    return result
}

function main() {
    println(count("cocoa"))
}
`, `function count(word: String): Map<Char, Int> {
    var result: Map<Char, Int> = [:]
    for (c in word) {
        result[c] = (result[c] ?: 0) + 1
    }
    return result
}

function main() {
    println(count("cocoa"))
}
`, { tests: `test "cocoa" {
    val c = count("cocoa")
    assert(c['c'] == 2, "there are 2 c's")
    assert(c['o'] == 2, "there are 2 o's")
    assert(c['a'] == 1, "there is 1 a")
}` }, "The old number is `result[c] ?: 0`."),

L(D, "queues", "Queues and stacks", `\`import collections\` brings more ways to keep things:

- \`Queue\`: who comes first is helped first
- \`Stack\`: the last one on top comes off first
- \`PriorityQueue\`: the smallest always comes first
- \`SortedMap\` and \`SortedSet\`: always in order

\`\`\`xoco
import collections

function main() {
    var line = Queue<String>()
    line.add("Ann")
    line.add("Bo")
    println(line.poll())   // Ann
    println(line.size)     // 1
}
\`\`\`

\`poll()\` takes the next one out, and gives \`null\` when nothing is left.

**Your turn:** a doctor helps the patient with the lowest number first. Use a \`PriorityQueue\` instead of the \`Queue\`.`,
`import collections

function main() {
    var patients = Queue<Int>()
    for (n in [7, 2, 5]) patients.add(n)
    while (patients.isNotEmpty()) println(patients.poll() ?: 0)
}
`, `import collections

function main() {
    var patients = PriorityQueue<Int>()
    for (n in [7, 2, 5]) patients.add(n)
    while (patients.isNotEmpty()) println(patients.poll() ?: 0)
}
`, { out: "2\n5\n7" }, `Only the name of the class has to change.`),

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
`function initial(name: String?): String {
    return "?"
}

function main() {
    println(initial("Ann"))
    println(initial(null))
}
`, `function initial(name: String?): String {
    if (name == null) return "?"
    return "\${name[0]}."
}

function main() {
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
`function total(line: String): Int = 0

function main() {
    println(total("3, 5, 8"))
}
`, `function total(line: String): Int = line.split(",").sumOf { it.trim().toInt() ?: 0 }

function main() {
    println(total("3, 5, 8"))
}
`, { tests: `test "three numbers" { assert(total("3, 5, 8") == 16, "3, 5, 8 is 16") }
test "something else" { assert(total("1, two, 3") == 4, "two is not a number, so it counts as 0") }` }, "`sumOf { ... }` adds up what the block gives for each piece."),

L(F, "class", "A class", `A class is a new kind of thing. Between \`( )\` stands what you need to make one. It has values, and functions that belong to it.

\`\`\`xoco
class Dog(name: String, age: Int) {
    val human: Int = age * 7
    function describe(): String = "$name is like a person of $human"
}

function main() {
    val rex = Dog("Rex", 3)
    println(rex.name)
    println(rex.describe())
}
\`\`\`

**Your turn:** make a class \`Box\` with a \`width\`, a \`height\` and a \`depth\` (all \`Int\`), and a function \`volume()\`.`,
`// write Box here

function main() {
    // println(Box(2, 3, 4).volume())
}
`, `class Box(width: Int, height: Int, depth: Int) {
    function volume(): Int = width * height * depth
}

function main() {
    println(Box(2, 3, 4).volume())
}
`, { tests: `test "the volume" { assert(Box(2, 3, 4).volume() == 24, "2 x 3 x 4 is 24") }
test "the sides" { assert(Box(2, 3, 4).depth == 4, "the last one is the depth") }` }, "`class Box(width: Int, ...) { function volume(): Int = ... }`"),

L(F, "java-style", "Types in front", `If you know Java, you can put the type in front, for variables, fields, parameters and functions. Both ways mean the same, and you can mix them.

\`\`\`xoco
class Player(String name, int score) {
    boolean isWinning() {
        return score > 100;
    }

    void show() {
        println("$name has $score points");
    }
}

void main() {
    Player p = Player("Ada", 120);
    p.show();
    println(p.isWinning());
}
\`\`\`

\`int\`, \`double\`, \`boolean\` and \`char\` are \`Int\`, \`Float\`, \`Bool\` and \`Char\`. \`void\` is a function that gives nothing back. The \`;\` may stay away.

**Your turn:** write \`int area()\` and \`boolean isSquare()\` for the rectangle.`,
`class Rectangle(int width, int height) {
}

void main() {
    Rectangle r = Rectangle(3, 4);
    println(r);
}
`, `class Rectangle(int width, int height) {
    int area() {
        return width * height;
    }

    boolean isSquare() {
        return width == height;
    }
}

void main() {
    Rectangle r = Rectangle(3, 4);
    println(r.area());
    println(r.isSquare());
}
`, { tests: `test "area" { assert(Rectangle(3, 4).area() == 12, "3 by 4 is 12") }
test "square" {
    assert(Rectangle(5, 5).isSquare(), "5 by 5 is a square")
    assert(!Rectangle(3, 4).isSquare(), "3 by 4 is not a square")
}` }, `\`int area() { return width * height; }\``),


L(F, "java-class", "A class as in Java", `You can also write a whole class the way Java does it. The fields stand inside, and a constructor gives them their values. \`new\` makes an object.

\`\`\`xoco
class Dog {
    private String name;
    private int age;

    public Dog(String name, int age) {
        this.name = name;
        this.age = age;
    }

    public Dog(String name) {
        this(name, 1);
    }

    public void show() {
        println("$name is $age");
    }
}

public class Main {
    public static void main(String[] args) {
        Dog rex = new Dog("Rex", 4);
        rex.show();
        new Dog("Bo").show();
    }
}
\`\`\`

\`this.name\` is the field, and \`name\` alone is what the constructor was given. The second constructor calls the first one with \`this(...)\`. The short way, \`class Dog(String name, int age)\`, makes the same thing.

**Your turn:** give \`Box\` a constructor for its width and height, and a second one for a square box, which takes one number.`,
`class Box {
    private int width;
    private int height;

    public int area() {
        return width * height;
    }
}

void main() {
    println(new Box(2, 3).area());
    println(new Box(4).area());
}
`, `class Box {
    private int width;
    private int height;

    public Box(int width, int height) {
        this.width = width;
        this.height = height;
    }

    public Box(int side) {
        this(side, side);
    }

    public int area() {
        return width * height;
    }
}

void main() {
    println(new Box(2, 3).area());
    println(new Box(4).area());
}
`, { out: "6\n16" }, "The second constructor is `public Box(int side) { this(side, side); }`."),

L(F, "switch", "Switch", `\`switch\` is Java's word for \`when\`. Each \`case\` is one possible value, and \`default\` is for all the others. With \`->\` only that one case runs.

\`\`\`xoco
String kind(int day) {
    return switch (day) {
        case 6, 7 -> "weekend";
        default -> "school day";
    };
}

void main() {
    println(kind(6));
    switch (kind(2)) {
        case "weekend" -> println("Sleep in!");
        default -> println("Get up!");
    }
}
\`\`\`

The old form with \`case 1:\` works too. There every case needs a \`break\` at its end, or the next one runs as well.

**Your turn:** write \`int legs(String animal)\`: a bird has 2 legs, a dog and a cat have 4, a spider has 8, and all others 0.`,
`void main() {
}
`, `int legs(String animal) {
    return switch (animal) {
        case "bird" -> 2;
        case "dog", "cat" -> 4;
        case "spider" -> 8;
        default -> 0;
    };
}

void main() {
    println(legs("cat"));
}
`, { tests: `test "bird" { assert(legs("bird") == 2, "a bird has 2") }
test "dog and cat" { assert(legs("dog") == 4 && legs("cat") == 4, "a dog and a cat have 4") }
test "spider" { assert(legs("spider") == 8, "a spider has 8") }
test "others" { assert(legs("fish") == 0, "all others have 0") }`, must: [[/switch\s*\(/, "Use `switch` here."]] }, "Two values can share a case: `case \"dog\", \"cat\" -> 4;`"),

L(F, "mutate", "Objects that change", `A field that can change is a \`var\`. A function that changes its object says so: \`mutate function\`. So you see at once what a call can do.

\`\`\`xoco
class Lamp {
    var on = false
    mutate function press() { on = !on }
}

function main() {
    var lamp = Lamp()
    lamp.press()
    println(lamp.on)
}
\`\`\`

**Your turn:** make a class \`Piggy\` with \`var cents = 0\`. \`put(n)\` adds money. \`take(n)\` takes it out and gives back \`true\`, but if there is too little, it changes nothing and gives back \`false\`.`,
`class Piggy {
    var cents = 0
}

function main() {
    var p = Piggy()
    println(p.cents)
}
`, `class Piggy {
    var cents = 0

    mutate function put(n: Int) {
        cents += n
    }

    mutate function take(n: Int): Bool {
        if (n > cents) return false
        cents -= n
        return true
    }
}

function main() {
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
}` }, "Both are `mutate function`. `take` has `: Bool` behind it."),

L(F, "init", "Getting an object ready", `\`init\` runs when an object is made. There you can work something out, and give fields their first value.

\`\`\`xoco
class Circle(double r) {
    final double area
    init {
        area = 3.14 * r * r
    }
}

function main() { println(Circle(2.0).area) }
\`\`\`

Xoco checks that no field stays empty. If a value only comes later, write \`late\` in front of the field: \`late var name: String\`.

If something is wrong with the values, \`init\` can refuse them. Then making the object can fail:

\`\`\`xoco
class Age(int years) {
    init throws String {
        if (years < 0) throw "nobody is $years years old"
    }
}

function main() {
    try {
        println(Age(-3).years)
    } catch (e) {
        println(e)
    }
}
\`\`\`

**Your turn:** give \`Name\` a field \`final int length\`, and let \`init\` set it to the number of letters.`,
`class Name(String text) {
}

function main() {
    println(Name("Ada"))
}
`, `class Name(String text) {
    final int length
    init {
        length = text.size
    }
}

function main() {
    println(Name("Ada").length)
}
`, { tests: `test "length" {
    assert(Name("Ada").length == 3, "Ada has 3 letters")
    assert(Name("").length == 0, "nothing has 0 letters")
}` }, `In the class: \`final int length\`, and then \`init { length = text.size }\`.`),

L(F, "data", "Plain facts", `A \`data class\` is for facts that belong together. It can be printed, compared and copied by itself.

\`\`\`xoco
data class Point(x: Int, y: Int)

function main() {
    val p = Point(1, 2)
    println(p)
    println(p == Point(1, 2))
    println(p.copy(y = 9))
}
\`\`\`

**Your turn:** make a data class \`Book\` with a \`title\` and a number of \`pages\`. \`thickest(books)\` gives the title of the book with the most pages. The list is never empty.`,
`function main() {
}
`, `data class Book(title: String, pages: Int)

function thickest(books: List<Book>): String {
    var best = Book("", 0)
    for (b in books) if (b.pages > best.pages) best = b
    return best.title
}

function main() {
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

function area(s: Shape): Float = when (s) {
    Circle(r) -> 3.14 * r * r
    Square(side) -> side * side
}

function main() { println(area(Shape.Square(3.0))) }
\`\`\`

**Your turn:** a robot understands \`Forward(steps: Int)\`, \`Back(steps: Int)\` and \`Stop\`. Make the enum \`Order\`, and a function \`move(order)\` that gives how far the robot goes: forward counts up, back is below zero, and stop is 0.`,
`function main() {
}
`, `enum Order {
    Forward(steps: Int)
    Back(steps: Int)
    Stop
}

function move(order: Order): Int = when (order) {
    Forward(n) -> n
    Back(n) -> -n
    Stop -> 0
}

function main() {
    println(move(Order.Forward(3)))
}
`, { tests: `test "forward" { assert(move(Order.Forward(3)) == 3, "forward 3 is 3") }
test "back" { assert(move(Order.Back(2)) == -2, "back 2 is -2") }
test "stop" { assert(move(Order.Stop) == 0, "stop is 0") }` }, "In `when (order)`, write `Forward(n) -> n`."),

L(F, "interface", "A promise", `An \`interface\` is a promise about what something can do. Different classes can keep it, and one list can hold them all.

\`\`\`xoco
interface Speaker {
    function sound(): String
}

class Cat : Speaker { function sound(): String = "meow" }
class Robot(id: Int) : Speaker { function sound(): String = "beep $id" }

function main() {
    val all: List<Speaker> = [Cat(), Robot(7)]
    for (s in all) println(s.sound())
}
\`\`\`

**Your turn:** make the interface \`Vehicle\` with a function \`wheels()\` that gives an \`Int\`, and the classes \`Car\` (4) and \`Bike\` (2). \`count(vehicles)\` adds up all wheels.`,
`function main() {
}
`, `interface Vehicle {
    function wheels(): Int
}

class Car : Vehicle { function wheels(): Int = 4 }
class Bike : Vehicle { function wheels(): Int = 2 }

function count(vehicles: List<Vehicle>): Int = vehicles.sumOf { it.wheels() }

function main() {
    println(count([Car(), Bike()]))
}
`, { tests: `test "all wheels" {
    val street: List<Vehicle> = [Car(), Bike(), Bike()]
    assert(count(street) == 8, "a car and two bikes have 8 wheels")
}` }, "`function count(vehicles: List<Vehicle>): Int = vehicles.sumOf { ... }`"),

L(F, "extend", "Build on another class", `A class can continue another one, as in Java. It gets everything of its parent, and can \`override\` what it does differently. \`super\` is the parent's own version.

\`\`\`xoco
abstract class Animal(name: String) {
    abstract function sound(): String
    function speak(): String = "$name says \${sound()}"
}

class Cow(name: String) : Animal(name) {
    override function sound(): String = "moo"
}

function main() { println(Cow("Bella").speak()) }
\`\`\`

\`abstract\` means that each child has to fill it in.

**Your turn:** make \`Duck\`, which says \`quack\`, and \`LoudDuck\`, a child of \`Duck\` whose \`speak()\` is the parent's version with \`!!\` behind it.`,
`abstract class Animal(name: String) {
    abstract function sound(): String
    function speak(): String = "$name says \${sound()}"
}

function main() {
}
`, `abstract class Animal(name: String) {
    abstract function sound(): String
    function speak(): String = "$name says \${sound()}"
}

class Duck(name: String) : Animal(name) {
    override function sound(): String = "quack"
}

class LoudDuck(name: String) : Duck(name) {
    override function speak(): String = super.speak() + "!!"
}

function main() {
    println(LoudDuck("Don").speak())
}
`, { tests: `test "a duck" { assert(Duck("Don").speak() == "Don says quack", "Don says quack") }
test "a loud duck" { assert(LoudDuck("Don").speak() == "Don says quack!!", "with two exclamation marks") }
test "family" {
    val a: Animal = LoudDuck("Don")
    assert(a is Duck, "a LoudDuck is a Duck too")
}` }, "`class LoudDuck(name: String) : Duck(name)`, and in it `super.speak() + \"!!\"`."),

L(F, "as", "Which kind is it?", `A variable for an \`Animal\` can hold any child of it. \`is\` asks which one it is, and \`as\` treats it as that one.

\`\`\`xoco
abstract class Animal(name: String)
class Dog(name: String) : Animal(name) {
    function bark(): String = "$name: woof"
}
class Cat(name: String) : Animal(name)

function main() {
    val a: Animal = Dog("Rex")
    println(a is Dog)
    println((a as Dog).bark())
}
\`\`\`

If it is something else, \`as\` stops the program. \`when\` is safer, because it only does what fits:

\`\`\`xoco
abstract class Animal(name: String)
class Dog(name: String) : Animal(name) {
    function bark(): String = "$name: woof"
}
class Cat(name: String) : Animal(name)

function main() {
    val a: Animal = Cat("Tom")
    when (a) {
        is Dog -> println(a.bark())
        else -> println("something else")
    }
}
\`\`\`

\`as\` also turns numbers into each other: \`7 as double\` is \`7.0\`.

**Your turn:** count the dogs in the list.`,
`abstract class Animal(name: String)
class Dog(name: String) : Animal(name)
class Cat(name: String) : Animal(name)

function dogs(all: List<Animal>): Int = 0

function main() {
    println(dogs([Dog("Rex"), Cat("Tom"), Dog("Bo")]))
}
`, `abstract class Animal(name: String)
class Dog(name: String) : Animal(name)
class Cat(name: String) : Animal(name)

function dogs(all: List<Animal>): Int = all.count { it is Dog }

function main() {
    println(dogs([Dog("Rex"), Cat("Tom"), Dog("Bo")]))
}
`, { tests: `test "two dogs" { assert(dogs([Dog("Rex"), Cat("Tom"), Dog("Bo")]) == 2, "there are two dogs") }
test "no dogs" { assert(dogs([Cat("Tom")]) == 0, "there is no dog") }` }, `\`all.count { it is Dog }\``),

L(F, "add-on", "Add to what is there", `You can give a type that already exists a new function. Inside, \`this\` is the value.

\`\`\`xoco
function String.shout(): String = this.uppercase() + "!"

function main() { println("hey".shout()) }
\`\`\`

**Your turn:** give \`Int\` a function \`isPrime()\`. A prime number is larger than 1, and only 1 and itself divide it.`,
`function Int.isPrime(): Bool = false

function main() {
    println([n for n in 1..30 if n.isPrime()])
}
`, `function Int.isPrime(): Bool {
    if (this < 2) return false
    for (d in 2..<this) {
        if (this % d == 0) return false
    }
    return true
}

function main() {
    println([n for n in 1..30 if n.isPrime()])
}
`, { tests: `test "primes" { assert([n for n in 1..12 if n.isPrime()] == [2, 3, 5, 7, 11], "up to 12 they are 2, 3, 5, 7 and 11") }
test "1 is not" { assert(!1.isPrime(), "1 is not a prime number") }` }, "Try every `d in 2..<this`. If one divides it, give back `false`."),

L(F, "same", "Classes that feel built in", `A class can say itself what \`==\`, \`<\`, \`-\` or a loop mean for it. It only needs functions with the right names.

\`\`\`xoco
class Card(String name, int value) : Comparable {
    override function equals(other: Card): Bool = value == other.value
    override function hashCode(): Int = value
    override function compareTo(other: Card): Int = value - other.value
    override function toString(): String = "[$name]"
}

function main() {
    println(Card("king", 13) == Card("roi", 13))
    println([Card("king", 13), Card("two", 2)].sorted())
}
\`\`\`

\`iterator()\` says what a loop over it gives, \`plus\` and \`minus\` are for \`+\` and \`-\`, and \`get\` is for \`[ ]\`.

**Your turn:** a \`Team\` should be ready for a loop. Give it \`iterator()\`, which gives a copy of its names.`,
`class Team(names: List<String>) {
}

function main() {
    val team = Team(["Ann", "Bo"])
    for (n in team) println(n)
}
`, `class Team(names: List<String>) {
    function iterator(): List<String> = names.clone()
}

function main() {
    val team = Team(["Ann", "Bo"])
    for (n in team) println(n)
}
`, { out: "Ann\nBo" }, `\`function iterator(): List<String> = names.clone()\``),

L(G, "own", "Look, change, or give away", `This is the special idea of Xoco. **Every list and object has one owner.** That is why Xoco needs no garbage collector, and why nobody can change your things behind your back.

Think of a toy. You can let somebody look at it, let them change it, or give it away:

\`\`\`xoco
function look(toys: List<String>) { println(toys.size) }
function paint(mutate toys: List<String>) { toys.add("red paint") }
function keep(own toys: List<String>) { println("mine: $toys") }

function main() {
    var toys = ["car"]
    look(toys)
    paint(mutate toys)
    keep(own toys)
}
\`\`\`

You see it at the call too: \`mutate toys\` can change it.

**Your turn:** \`addGuest\` should add a name to the list of the caller, but only if it is not in there yet.`,
`function addGuest(guests: List<String>, name: String) {
}

function main() {
    var guests = ["Ann"]
    addGuest(guests, "Bo")
    addGuest(guests, "Ann")
    println(guests)
}
`, `function addGuest(mutate guests: List<String>, name: String) {
    if (name !in guests) guests.add(name)
}

function main() {
    var guests = ["Ann"]
    addGuest(mutate guests, "Bo")
    addGuest(mutate guests, "Ann")
    println(guests)
}
`, { out: `["Ann", "Bo"]`, must: [[/mutate guests\s*:/, "The function has to say that it changes the list: mutate guests."]] }, "Write `mutate` before the parameter, and also at both calls."),

L(G, "move", "Given away", `If you give a list to somebody else, it is not yours any more. Xoco finds that before the program runs:

\`\`\`xoco-error
val toys = ["car"]
val hers = toys      // given away
println(toys)        // a mistake
\`\`\`

If you both need one, make a copy: \`toys.clone()\`. Numbers, text and data classes of plain values are copied by themselves.

**Your turn:** this program has that mistake. Repair it, so that it prints \`["car"]\` and then \`["car", "doll"]\`.`,
`function main() {
    val mine = ["car"]
    var hers = mine
    hers.add("doll")
    println(mine)
    println(hers)
}
`, `function main() {
    val mine = ["car"]
    var hers = mine.clone()
    hers.add("doll")
    println(mine)
    println(hers)
}
`, { out: `["car"]\n["car", "doll"]`, must: [[/clone/, "Use clone() to make a copy."]] }, "The light bulb (Alt+Enter) can do this one for you."),

L(H, "throws", "Say that it can fail", `A function that can fail says so with \`throws\`. \`throw\` stops it with a reason.

\`\`\`xoco
function half(n: Int): Int throws String {
    if (n % 2 != 0) throw "$n is odd"
    return n / 2
}

function main() {
    println(try { half(5) } catch (e) { 0 })
}
\`\`\`

Whoever calls it has to do something about it. You cannot forget it.

**Your turn:** \`share(sweets, children)\` gives how many each child gets. Without children, it throws the text \`nobody here\`.`,
`function share(sweets: Int, children: Int): Int = sweets / children

function main() {
    println(share(12, 3))
}
`, `function share(sweets: Int, children: Int): Int throws String {
    if (children == 0) throw "nobody here"
    return sweets / children
}

function main() {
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
`function parse(text: String): Int throws String {
    val n = text.toInt()
    if (n == null) throw "$text is not a number"
    return n
}

function sum(texts: List<String>): Int {
    var total = 0
    for (t in texts) {
        // add parse(t), or print why not
    }
    return total
}

function main() {
    println(sum(["1", "two", "3"]))
}
`, `function parse(text: String): Int throws String {
    val n = text.toInt()
    if (n == null) throw "$text is not a number"
    return n
}

function sum(texts: List<String>): Int {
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

function main() {
    println(sum(["1", "two", "3"]))
}
`, { out: "skipped: two is not a number\n4" }, "Put `try { ... } catch (e) { ... }` inside the loop."),

L(H, "kinds", "Different problems", `Each kind of problem can have a class of its own. Then \`catch\` can treat them differently, and \`|\` puts some of them together.

\`\`\`xoco
class Missing(String what)
class Broken(String what)
class Tired(int hours)

function fetch(n: Int): String throws Missing, Broken, Tired {
    if (n == 1) throw Missing("the key")
    if (n == 2) throw Broken("the door")
    if (n == 3) throw Tired(9)
    return "all fine"
}

function main() {
    for (n in 0..3) {
        try {
            println(fetch(n))
        } catch (e: Missing | Broken) {
            println("problem with \${e.what}")
        } catch (e: Tired) {
            println("sleep \${e.hours} hours")
        }
    }
}
\`\`\`

Xoco makes sure that you forget none of them.

**Your turn:** handle both problems of \`pay\` with one \`catch\`, which gives \`-1\`.`,
`class TooPoor(int missing)
class Closed(int until)

function pay(int money, boolean open): Int throws TooPoor, Closed {
    if (!open) throw Closed(9)
    if (money < 5) throw TooPoor(5 - money)
    return money - 5
}

function change(int money, boolean open): Int {
    return money
}

function main() {
    println(change(8, true))
}
`, `class TooPoor(int missing)
class Closed(int until)

function pay(int money, boolean open): Int throws TooPoor, Closed {
    if (!open) throw Closed(9)
    if (money < 5) throw TooPoor(5 - money)
    return money - 5
}

function change(int money, boolean open): Int {
    try {
        return pay(money, open)
    } catch (e: TooPoor | Closed) {
        return -1
    }
}

function main() {
    println(change(8, true))
}
`, { tests: `test "it works" { assert(change(8, true) == 3, "8 - 5 is 3") }
test "too poor" { assert(change(2, true) == -1, "2 is not enough") }
test "closed" { assert(change(8, false) == -1, "the shop is closed") }` }, `\`try { return pay(money, open) } catch (e: TooPoor | Closed) { return -1 }\``),

L(I, "tests", "Test your own code", `A \`test\` checks a piece of your program. All tests run with one button, and you see at once what broke. Write them next to your code, or in a file of their own.

\`\`\`xoco
function double(n: Int) = n * 2

test "double works" {
    assert(double(4) == 8)
    assert(double(0) == 0, "zero stays zero")
}
\`\`\`

**Your turn:** \`isLeap\` has a mistake: a year such as 1900 is not a leap year, but 2000 is. Repair it, and add a test for 1900.

The rule: a year is a leap year if 4 divides it, except when 100 divides it; but if 400 divides it, it is one after all.`,
`function isLeap(year: Int): Bool = year % 4 == 0

test "usual years" {
    assert(isLeap(2024))
    assert(!isLeap(2023))
}
`, `function isLeap(year: Int): Bool = year % 400 == 0 || (year % 4 == 0 && year % 100 != 0)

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
    mutate function push(own item: T) { items.add(item) }
    mutate function pop(): T? = items.removeLast()
    val size: Int get() = items.size
}

function main() {
    var s = Stack<Int>()
    s.push(1)
    s.push(2)
    println(s.pop(), s.size)
}
\`\`\`

**Your turn:** write \`countSame\`: how often is a value in a list? It should work for every type that can be compared: \`function <T: Comparable> countSame(list: List<T>, value: T): Int\`.`,
`function main() {
    // println(countSame([1, 2, 1], 1))
}
`, `function <T: Comparable> countSame(list: List<T>, value: T): Int {
    var n = 0
    for (x in list) if (x == value) n++
    return n
}

function main() {
    println(countSame([1, 2, 1], 1))
}
`, { tests: `test "numbers" { assert(countSame([1, 2, 1], 1) == 2, "1 is in it twice") }
test "text" { assert(countSame(["a", "b"], "c") == 0, "c is not in it") }` }, "Go through the list and count with `if (x == value) n++`."),

L(I, "spawn", "Many things at once", `\`spawn\` starts work that runs at the same time. \`wait()\` gives you its result.

\`\`\`xoco
function slow(n: Int): Int {
    sleep(100)
    return n * 10
}

function main() {
    val tasks = [spawn { slow(n) } for n in 1..3]
    println(tasks.map { it.wait() })
}
\`\`\`

All three wait together, so it takes 100 milliseconds and not 300. A value that several tasks change goes into a \`Shared\`: only one can use it at a time.

**Your turn:** make this program faster. All 10 pages should be fetched at the same time.`,
`function fetch(page: Int): Int {
    sleep(60)
    return page * page
}

function main() {
    val from = clock()
    val sizes = [fetch(n) for n in 1..10]
    println(sizes.sum())
    println(clock() - from < 0.4 ? "fast" : "slow")
}
`, `function fetch(page: Int): Int {
    sleep(60)
    return page * page
}

function main() {
    val from = clock()
    val tasks = [spawn { fetch(n) } for n in 1..10]
    val sizes = tasks.map { it.wait() }
    println(sizes.sum())
    println(clock() - from < 0.4 ? "fast" : "slow")
}
`, { out: "385\nfast" }, "First a list of tasks with `spawn { ... }`, and only then `wait()` for all."),

L(I, "yield", "One value at a time", `A function with \`yield\` hands out a value and waits until somebody wants the next one. So it never works too much, and it may even have no end. It gives a \`Channel\`.

\`\`\`xoco
function countdown(from: Int): Channel<Int> {
    for (n in from downTo 1) yield n
}

function main() {
    for (n in countdown(3)) println(n)
}
\`\`\`

**Your turn:** write \`fib()\`. It hands out the numbers 1, 1, 2, 3, 5, 8 and so on, without an end: each one is the sum of the two before it.`,
`function fib(): Channel<Int> {
    yield 1
}

function main() {
    for (n in fib()) {
        if (n > 50) break
        println(n)
    }
}
`, `function fib(): Channel<Int> {
    var a = 1
    var b = 1
    while (true) {
        yield a
        val next = a + b
        a = b
        b = next
    }
}

function main() {
    for (n in fib()) {
        if (n > 50) break
        println(n)
    }
}
`, { out: "1\n1\n2\n3\n5\n8\n13\n21\n34" }, "Remember two numbers, `a` and `b`. In a `while (true)`: `yield a`, then move both one step on."),

L(I, "dates", "Days and clocks", `\`import time\` brings \`Date\`, for a day, and \`DateTime\`, for a day with a time.

\`\`\`xoco
import time

function main() {
    val d = Date(2026, 12, 24)
    println(d.weekday())
    println(d.plusDays(8))
    println(d.format("dd.MM.yyyy"))
    println(Date(2024, 1, 31).plusMonths(1))
    println(Date.parse("2026-02-30"))
}
\`\`\`

There is no 30th of February, so \`parse\` gives \`null\`. \`Date.today()\` and \`DateTime.now()\` ask the clock of the computer.

**Your turn:** write \`daysToGo\`, which counts the days from one date to another.`,
`import time

function daysToGo(from: Date, to: Date): Int = 0

function main() {
    println(daysToGo(Date(2026, 12, 1), Date(2026, 12, 24)))
}
`, `import time

function daysToGo(from: Date, to: Date): Int = from.daysUntil(to)

function main() {
    println(daysToGo(Date(2026, 12, 1), Date(2026, 12, 24)))
}
`, { tests: `test "december" { assert(daysToGo(Date(2026, 12, 1), Date(2026, 12, 24)) == 23, "from the 1st to the 24th are 23 days") }
test "leap year" { assert(daysToGo(Date(2024, 2, 28), Date(2024, 3, 1)) == 2, "2024 has a 29th of February") }` }, `\`from.daysUntil(to)\``),

L(I, "shop", "Put it all together", `This one uses most of what you know. A shop has things with a price and a number in stock.

**Your turn:** finish \`Shop\`.

- \`add(name, price, count)\` puts something in the shop. If it is already there, only the count goes up.
- \`buy(name, count)\` takes it out and gives back what it costs. It throws \`"no ..."\` with the name if the shop does not have it, and \`"only ... left"\` with the number if there is too little.
- \`value()\` is what everything in the shop is worth together.

Take your time, and press Check as often as you like. After this, you know the language, and it is time for windows, drawings and 3D.`,
`class Item(price: Int, var count: Int)

class Shop {
    private var items: Map<String, Item> = [:]

    mutate function add(name: String, price: Int, count: Int) {
    }

    mutate function buy(name: String, count: Int): Int throws String {
        throw "no $name"
    }

    function value(): Int = 0
}

function main() {
    var shop = Shop()
    shop.add("pen", 2, 10)
    println(shop.value())
}
`, `class Item(price: Int, var count: Int)

class Shop {
    private var items: Map<String, Item> = [:]

    mutate function add(name: String, price: Int, count: Int) {
        if (name in items) {
            items[name]!!.count += count
        } else {
            items[name] = Item(price, count)
        }
    }

    mutate function buy(name: String, count: Int): Int throws String {
        if (name !in items) throw "no $name"
        val left = items[name]!!.count
        if (left < count) throw "only $left left"
        items[name]!!.count -= count
        return items[name]!!.price * count
    }

    function value(): Int {
        var total = 0
        for ((_, item) in items) total += item.price * item.count
        return total
    }
}

function main() {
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
...more,
];
