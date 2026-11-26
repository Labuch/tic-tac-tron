// Serveur de TicTacTron : un processus à lui, déployé par le dépôt tic-tac-tron
// (voir repos/tic-tac-tron/README.md). Le jeu n'a pas d'engine : ws-game relaie
// les messages entre joueurs et garde l'état que le front lui confie.
package main

import (
	"log"

	"github.com/joho/godotenv"

	"github.com/Labuch/wsgame"
)

func main() {
	_ = godotenv.Load()
	if err := wsgame.Serve("tic-tac-tron", nil); err != nil {
		log.Fatal(err)
	}
}
