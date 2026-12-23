/**
 * server -> client opcodes for friends server
 */
export const enum FriendsServerOpcodes {
    UPDATE_FRIENDLIST,
    UPDATE_IGNORELIST,
    PRIVATE_MESSAGE,
    // temporarily in the friend server
    RELAY_MUTE,
    RELAY_KICK,
    RELAY_SHUTDOWN,
    RELAY_BROADCAST,
    RELAY_TRACK,
    RELAY_RELOAD,
    RELAY_CLEARLOGINS,
    RELAY_CLEARLOGOUTS,
    RELAY_QUEUESCRIPT
}
