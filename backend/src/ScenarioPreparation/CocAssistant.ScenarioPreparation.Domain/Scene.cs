namespace CocAssistant.ScenarioPreparation.Domain;

/// <summary>
/// One of a Scenario's ordered Scenes (CONTEXT.md, Scene). It stores its Campaign id beside its Scenario id (ADR 0016),
/// owns its status and the editing rules that follow from it, and holds its place in the prepared order as Position,
/// which is never exposed to clients (ADR 0014).
/// </summary>
public class Scene
{
    public const int TitleMaxLength = 200;
    public const int LocationMaxLength = 200;

    private readonly List<NonPlayerEntityLink> _nonPlayerEntityLinks = [];
    private readonly List<ItemLink> _itemLinks = [];
    private readonly List<Handout> _handouts = [];
    private readonly List<InvestigatorPresence> _investigatorsPresent = [];
    private readonly List<Reveal> _reveals = [];

    public Guid Id { get; private set; }
    public Guid CampaignId { get; private set; }
    public Guid ScenarioId { get; private set; }
    public string Title { get; private set; }
    public string Location { get; private set; }

    /// <summary>The validated Lexical JSON text exactly as received (ADR 0015), or null when the Scene has no Keeper notes.</summary>
    public string? KeeperNotes { get; private set; }

    /// <summary>
    /// The Keeper notes' own version (ADR 0037). It is never incremented in memory and is never an EF concurrency token:
    /// only the conditional notes update advances it, so a notes save can never make a start or finish fail.
    /// </summary>
    public int NotesVersion { get; private set; }

    public int Position { get; private set; }
    public SceneStatus Status { get; private set; }
    public DateTimeOffset? StartedAt { get; private set; }
    public DateTimeOffset? FinishedAt { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }

    /// <summary>The optimistic concurrency token (ADR 0025). Every status change and every change that must lose to one increments it.</summary>
    public int Version { get; private set; }

    /// <summary>The ids of the Investigators present, kept after the Scene finishes (ADR 0024). Empty while the Scene is Prepared.</summary>
    public IReadOnlyList<Guid> InvestigatorsPresent => _investigatorsPresent.Select(presence => presence.InvestigatorId).Order().ToList();

    /// <summary>The Reveals made on this Scene, newest first: RevealedAt descending, then Id (PBI-SPL-002 D5).</summary>
    public IReadOnlyList<Reveal> Reveals => _reveals.OrderByDescending(reveal => reveal.RevealedAt).ThenBy(reveal => reveal.Id).ToList();

    /// <summary>The Non-Player Entity links in the order linked: CreatedAt, then Id (spec.md, Scene API).</summary>
    public IReadOnlyList<NonPlayerEntityLink> NonPlayerEntityLinks =>
        _nonPlayerEntityLinks.OrderBy(link => link.CreatedAt).ThenBy(link => link.Id).ToList();

    /// <summary>The Item links in the order linked: CreatedAt, then Id (spec.md, Scene API).</summary>
    public IReadOnlyList<ItemLink> ItemLinks =>
        _itemLinks.OrderBy(link => link.CreatedAt).ThenBy(link => link.Id).ToList();

    /// <summary>The Handouts in the Scene's order: Position, then CreatedAt, then Id (ADR 0014).</summary>
    public IReadOnlyList<Handout> Handouts => HandoutCollection.InOrder(_handouts);

    /// <summary>Only a Prepared Scene can be removed.</summary>
    public bool IsRemovable => Status == SceneStatus.Prepared;

    private Scene()
    {
        Title = string.Empty;
        Location = string.Empty;
    }

    private Scene(Scenario scenario, string title, string location, string? keeperNotes, int position, DateTimeOffset createdAt)
    {
        Id = Guid.NewGuid();
        CampaignId = scenario.CampaignId;
        ScenarioId = scenario.Id;
        Title = title;
        Location = location;
        KeeperNotes = keeperNotes;
        Position = position;
        Status = SceneStatus.Prepared;
        CreatedAt = createdAt;
    }

    /// <summary>Creates a Prepared Scene at the given position, or refuses fields outside their limits.</summary>
    public static SceneCreation Create(Scenario scenario, string title, string? location, string? keeperNotes, int position, DateTimeOffset now)
    {
        var outcome = Validate(title, location, keeperNotes, out var trimmedTitle, out var trimmedLocation);
        return outcome == SceneFieldsOutcome.Accepted
            ? new SceneCreation(outcome, new Scene(scenario, trimmedTitle, trimmedLocation, keeperNotes, position, now))
            : new SceneCreation(outcome, null);
    }

    /// <summary>
    /// Replaces the title and location under the creation rules while the Scene is Prepared or Active; a refused edit changes
    /// nothing. Keeper notes are saved through their own versioned endpoint and are never touched here. Never touches Position.
    /// </summary>
    public SceneFieldsOutcome Edit(string title, string? location)
    {
        if (Status == SceneStatus.Finished)
        {
            return SceneFieldsOutcome.SceneFinished;
        }

        var outcome = ValidateFields(title, location, out var trimmedTitle, out var trimmedLocation);
        if (outcome == SceneFieldsOutcome.Accepted)
        {
            Title = trimmedTitle;
            Location = trimmedLocation;
        }

        return outcome;
    }

    /// <summary>
    /// Whether a Keeper notes save based on <paramref name="notesVersion"/> may proceed, without changing anything: the version
    /// first, then the rich text, in every status including Finished (ADR 0037). Like <see cref="CheckStart"/>.
    /// </summary>
    public KeeperNotesSaveOutcome CheckKeeperNotesSave(string? keeperNotes, int notesVersion) =>
        notesVersion != NotesVersion
            ? KeeperNotesSaveOutcome.StaleNotesVersion
            : KeeperNotesAreValid(keeperNotes)
                ? KeeperNotesSaveOutcome.Accepted
                : KeeperNotesSaveOutcome.InvalidKeeperNotes;

    /// <summary>
    /// Starts a Prepared Scene with the given Investigators present. Status is checked before the list, then the list: not
    /// empty, no duplicate, every id in the approved set. A refused start changes nothing.
    /// </summary>
    public SceneTransitionOutcome Start(DateTimeOffset now, IReadOnlyCollection<Guid> presentInvestigatorIds, IReadOnlyCollection<Guid> approvedInvestigatorIds)
    {
        var outcome = CheckStart(presentInvestigatorIds, approvedInvestigatorIds);
        if (outcome != SceneTransitionOutcome.Transitioned)
        {
            return outcome;
        }

        Status = SceneStatus.Active;
        StartedAt = now;
        SetInvestigatorsPresent(presentInvestigatorIds);
        IncrementVersion();
        return SceneTransitionOutcome.Transitioned;
    }

    /// <summary>
    /// Whether <see cref="Start"/> would succeed, without changing anything: status first, then the present list. Scene Play checks
    /// a finish-then-start with it before the first write (ADR 0025).
    /// </summary>
    public SceneTransitionOutcome CheckStart(IReadOnlyCollection<Guid> presentInvestigatorIds, IReadOnlyCollection<Guid> approvedInvestigatorIds) =>
        Status == SceneStatus.Prepared
            ? ValidatePresent(presentInvestigatorIds, approvedInvestigatorIds)
            : SceneTransitionOutcome.NotPrepared;

    /// <summary>Finishes an Active Scene and keeps its Investigators present; any other status refuses.</summary>
    public SceneTransitionOutcome Finish(DateTimeOffset now)
    {
        if (Status != SceneStatus.Active)
        {
            return SceneTransitionOutcome.NotActive;
        }

        Status = SceneStatus.Finished;
        FinishedAt = now;
        IncrementVersion();
        return SceneTransitionOutcome.Transitioned;
    }

    /// <summary>Replaces the Investigators present of an Active Scene under the start rules; a refused change changes nothing.</summary>
    public SceneTransitionOutcome ReplaceInvestigatorsPresent(IReadOnlyCollection<Guid> presentInvestigatorIds, IReadOnlyCollection<Guid> approvedInvestigatorIds)
    {
        if (Status != SceneStatus.Active)
        {
            return SceneTransitionOutcome.NotActive;
        }

        var outcome = ValidatePresent(presentInvestigatorIds, approvedInvestigatorIds);
        if (outcome != SceneTransitionOutcome.Transitioned)
        {
            return outcome;
        }

        SetInvestigatorsPresent(presentInvestigatorIds);
        IncrementVersion();
        return SceneTransitionOutcome.Transitioned;
    }

    /// <summary>
    /// Reveals a Player-facing Handout (of this Scene or of a linked Item), a Non-Player Entity link, or a linked Item of this
    /// Active Scene to the given Investigators present, or to all of them when <paramref name="recipientIds"/> is null. Checks run
    /// in this order: Active, revealable subject type, subject on this Scene, subject Player-facing, then the recipients under the
    /// present-list rules. An Item Reveal snapshots its name and Player-facing description (ADR 0029). The Reveal adds rows only and
    /// never touches <see cref="Version"/> (PBI-SPL-002 D2). A refused Reveal changes nothing. The owning Item of an Item or Item
    /// Handout Reveal is returned, so the caller can mark it in play.
    /// </summary>
    public RevealResult Reveal(RevealSubject subject, IReadOnlyCollection<Guid>? recipientIds, DateTimeOffset now, IReadOnlyCollection<Item>? linkedItems = null)
    {
        var subjectCheck = SceneRevealChecks.CheckSubject(Status, subject, _handouts, _nonPlayerEntityLinks, linkedItems ?? []);
        if (subjectCheck.Outcome != RevealOutcome.Revealed)
        {
            return new RevealResult(subjectCheck.Outcome, null);
        }

        var recipients = recipientIds ?? InvestigatorsPresent;
        var recipientOutcome = SceneRevealChecks.CheckRecipients(recipients, InvestigatorsPresent);
        if (recipientOutcome != RevealOutcome.Revealed)
        {
            return new RevealResult(recipientOutcome, null);
        }

        var reveal = subjectCheck.Handout is not null
            ? Domain.Reveal.FromHandout(Id, subjectCheck.Handout, recipients, now)
            : subjectCheck.Link is not null
                ? Domain.Reveal.FromNonPlayerEntityLink(Id, subjectCheck.Link!, recipients, now)
                : Domain.Reveal.FromItem(Id, subjectCheck.OwningItem!, recipients, now);
        _reveals.Add(reveal);
        return new RevealResult(RevealOutcome.Revealed, reveal, subjectCheck.OwningItem);
    }

    /// <summary>
    /// Gives a linked Item of this Active Scene to an Investigator present: one Item Reveal to the new holder only, committed with
    /// the holder change in the same save (ADR 0029). Checks run in this order: Active, the Item linked, the Investigator present,
    /// then whether they already hold it. Giving a held Item to someone else moves it; the former holder, if any, is returned and
    /// keeps the Clue. A refused give changes nothing.
    /// </summary>
    public GiveItemResult GiveItem(Item item, Guid investigatorId, DateTimeOffset now)
    {
        if (Status != SceneStatus.Active)
        {
            return new GiveItemResult(GiveItemOutcome.NotActive, null, null);
        }

        if (_itemLinks.All(link => link.ItemId != item.Id))
        {
            return new GiveItemResult(GiveItemOutcome.SubjectNotFound, null, null);
        }

        if (!InvestigatorsPresent.Contains(investigatorId))
        {
            return new GiveItemResult(GiveItemOutcome.RecipientNotPresent, null, null);
        }

        if (item.HolderInvestigatorId == investigatorId)
        {
            return new GiveItemResult(GiveItemOutcome.AlreadyHolder, null, null);
        }

        var reveal = Domain.Reveal.FromItem(Id, item, [investigatorId], now);
        _reveals.Add(reveal);
        var formerHolder = item.GiveTo(investigatorId, reveal.Id);
        return new GiveItemResult(GiveItemOutcome.Given, reveal, formerHolder);
    }

    /// <summary>
    /// Called when a delete removes material this Scene links (ADR 0025). Returns false unless the Scene is Prepared; otherwise
    /// increments the version, so a start racing the delete makes one of the two saves fail.
    /// </summary>
    public bool GuardLinkedMaterialRemoval()
    {
        if (Status != SceneStatus.Prepared)
        {
            return false;
        }

        IncrementVersion();
        return true;
    }

    /// <summary>
    /// Links a Non-Player Entity of this Scene's Campaign while the Scene is Prepared or Active. The same entity may be linked
    /// again; each link has its own id. Status is checked first, then the entity fact, then the fields, so a Finished Scene
    /// answers <see cref="NonPlayerEntityLinkOutcome.SceneFinished"/> even for an entity outside the Campaign (PBI-SP-006 D4).
    /// A refused link changes nothing.
    /// </summary>
    public NonPlayerEntityLinkResult LinkNonPlayerEntity(NonPlayerEntityType type, Guid nonPlayerEntityId, bool entityInCampaign, string playerFacingName, string? playerFacingDescription, DateTimeOffset now)
    {
        if (Status == SceneStatus.Finished)
        {
            return new NonPlayerEntityLinkResult(NonPlayerEntityLinkOutcome.SceneFinished, null);
        }

        if (!entityInCampaign)
        {
            return new NonPlayerEntityLinkResult(NonPlayerEntityLinkOutcome.NonPlayerEntityNotInCampaign, null);
        }

        var outcome = NonPlayerEntityLink.Validate(playerFacingName, playerFacingDescription, out var trimmedName);
        if (outcome != NonPlayerEntityLinkOutcome.Accepted)
        {
            return new NonPlayerEntityLinkResult(outcome, null);
        }

        var link = NonPlayerEntityLink.Create(Id, type, nonPlayerEntityId, trimmedName, playerFacingDescription, now);
        _nonPlayerEntityLinks.Add(link);
        return new NonPlayerEntityLinkResult(outcome, link);
    }

    /// <summary>Replaces a link's Player-facing fields; the entity is fixed. Status, then the link, then the fields are checked.</summary>
    public NonPlayerEntityLinkResult EditNonPlayerEntityLink(Guid linkId, string playerFacingName, string? playerFacingDescription)
    {
        if (Status == SceneStatus.Finished)
        {
            return new NonPlayerEntityLinkResult(NonPlayerEntityLinkOutcome.SceneFinished, null);
        }

        var link = _nonPlayerEntityLinks.Find(candidate => candidate.Id == linkId);
        if (link is null)
        {
            return new NonPlayerEntityLinkResult(NonPlayerEntityLinkOutcome.LinkNotFound, null);
        }

        var outcome = NonPlayerEntityLink.Validate(playerFacingName, playerFacingDescription, out var trimmedName);
        if (outcome != NonPlayerEntityLinkOutcome.Accepted)
        {
            return new NonPlayerEntityLinkResult(outcome, null);
        }

        link.Replace(trimmedName, playerFacingDescription);
        return new NonPlayerEntityLinkResult(outcome, link);
    }

    /// <summary>Removes a link while the Scene is Prepared or Active; the profile itself is untouched.</summary>
    public NonPlayerEntityLinkOutcome UnlinkNonPlayerEntity(Guid linkId)
    {
        if (Status == SceneStatus.Finished)
        {
            return NonPlayerEntityLinkOutcome.SceneFinished;
        }

        var link = _nonPlayerEntityLinks.Find(candidate => candidate.Id == linkId);
        if (link is null)
        {
            return NonPlayerEntityLinkOutcome.LinkNotFound;
        }

        _nonPlayerEntityLinks.Remove(link);
        return NonPlayerEntityLinkOutcome.Accepted;
    }

    /// <summary>
    /// Links an Item while the Scene is Prepared or Active. Status is checked before the Item fact, so a Finished Scene answers
    /// <see cref="ItemLinkOutcome.SceneFinished"/> even for an Item outside the Campaign (PBI-SP-008 D4). Linking an Item that is
    /// already linked returns the existing link and adds none.
    /// </summary>
    public ItemLinkResult LinkItem(Guid itemId, bool itemInCampaign, DateTimeOffset now)
    {
        if (Status == SceneStatus.Finished)
        {
            return new ItemLinkResult(ItemLinkOutcome.SceneFinished, null);
        }

        if (!itemInCampaign)
        {
            return new ItemLinkResult(ItemLinkOutcome.ItemNotInCampaign, null);
        }

        var existing = _itemLinks.Find(candidate => candidate.ItemId == itemId);
        if (existing is not null)
        {
            return new ItemLinkResult(ItemLinkOutcome.AlreadyLinked, existing);
        }

        var link = ItemLink.Create(Id, itemId, now);
        _itemLinks.Add(link);
        return new ItemLinkResult(ItemLinkOutcome.Linked, link);
    }

    /// <summary>Removes an Item link while the Scene is Prepared or Active; the Item itself is untouched.</summary>
    public ItemLinkOutcome UnlinkItem(Guid linkId)
    {
        if (Status == SceneStatus.Finished)
        {
            return ItemLinkOutcome.SceneFinished;
        }

        var link = _itemLinks.Find(candidate => candidate.Id == linkId);
        if (link is null)
        {
            return ItemLinkOutcome.LinkNotFound;
        }

        _itemLinks.Remove(link);
        return ItemLinkOutcome.Unlinked;
    }

    /// <summary>
    /// Adds a Handout after the others while the Scene is Prepared or Active. Status is checked before the fields; a refused
    /// add changes nothing.
    /// </summary>
    public HandoutResult AddHandout(HandoutKind? kind, HandoutVisibility? visibility, string title, string? content, DateTimeOffset now) =>
        Status == SceneStatus.Finished
            ? new HandoutResult(HandoutOutcome.SceneFinished, null)
            : HandoutCollection.Add(_handouts, HandoutOwner.ForScene(Id), kind, visibility, title, content, now);

    /// <summary>
    /// Adds an Image, Document, or Map Handout after the others while the Scene is Prepared or Active. Status is checked
    /// before the fields; a refused add changes nothing. The caller has detected the file's media type from its bytes.
    /// </summary>
    public HandoutResult AddFileHandout(HandoutKind? kind, HandoutVisibility? visibility, string title, HandoutFile? file, DateTimeOffset now, string? imageDescription = null) =>
        Status == SceneStatus.Finished
            ? new HandoutResult(HandoutOutcome.SceneFinished, null)
            : HandoutCollection.AddFile(_handouts, HandoutOwner.ForScene(Id), kind, visibility, title, file, imageDescription, now);

    /// <summary>
    /// Replaces a file Handout's kind (within its family), visibility, and title, and its file when one is given, while the
    /// Scene is Prepared or Active; Position is kept. The image description is replaced as a whole. The replaced key is returned
    /// only on a Prepared Scene, where the old blob can never have been revealed and may be deleted (ADR 0021); that replace also
    /// increments the version, so a start racing it makes one of the two saves fail (ADR 0025, PBI-SPL-002 D2).
    /// </summary>
    public HandoutFileEditResult EditFileHandout(Guid handoutId, HandoutKind? kind, HandoutVisibility? visibility, string title, HandoutFile? file, string? imageDescription = null)
    {
        if (Status == SceneStatus.Finished)
        {
            return new HandoutFileEditResult(HandoutOutcome.SceneFinished, null, null);
        }

        var result = HandoutCollection.EditFile(_handouts, handoutId, kind, visibility, title, file, imageDescription, Status == SceneStatus.Prepared);
        if (result.ReplacedKey is not null)
        {
            IncrementVersion();
        }

        return result;
    }

    /// <summary>Replaces a Handout's fields, including its kind, while the Scene is Prepared or Active. Status, then the Handout, then the fields are checked; Position is kept.</summary>
    public HandoutResult EditHandout(Guid handoutId, HandoutKind? kind, HandoutVisibility? visibility, string title, string? content) =>
        Status == SceneStatus.Finished
            ? new HandoutResult(HandoutOutcome.SceneFinished, null)
            : HandoutCollection.Edit(_handouts, handoutId, kind, visibility, title, content);

    /// <summary>Removes a Handout only while the Scene is Prepared; status is checked before the Handout, so an unknown id on an Active Scene is still refused.</summary>
    public HandoutRemovalOutcome RemoveHandout(Guid handoutId)
    {
        if (!IsRemovable)
        {
            return HandoutRemovalOutcome.SceneNotPrepared;
        }

        var outcome = HandoutCollection.Remove(_handouts, handoutId);
        if (outcome == HandoutRemovalOutcome.Removed)
        {
            IncrementVersion();
        }

        return outcome;
    }

    /// <summary>Renumbers the Handouts 1..n to the requested order while the Scene is Prepared or Active (ADR 0014). All or nothing.</summary>
    public HandoutOrderOutcome ReorderHandouts(IReadOnlyList<Guid> handoutIds) =>
        Status == SceneStatus.Finished ? HandoutOrderOutcome.SceneFinished : HandoutCollection.Reorder(_handouts, handoutIds);

    /// <summary>Sets the place in the prepared order; only <see cref="SceneOrder"/> reorders.</summary>
    internal void MoveTo(int position) => Position = position;

    private void IncrementVersion() => Version++;

    internal static SceneTransitionOutcome ValidatePresent(IReadOnlyCollection<Guid> presentInvestigatorIds, IReadOnlyCollection<Guid> approvedInvestigatorIds)
    {
        if (presentInvestigatorIds.Count == 0)
        {
            return SceneTransitionOutcome.NoInvestigatorPresent;
        }

        if (presentInvestigatorIds.Distinct().Count() != presentInvestigatorIds.Count)
        {
            return SceneTransitionOutcome.DuplicateInvestigator;
        }

        return presentInvestigatorIds.All(approvedInvestigatorIds.Contains)
            ? SceneTransitionOutcome.Transitioned
            : SceneTransitionOutcome.InvestigatorNotApproved;
    }

    private void SetInvestigatorsPresent(IReadOnlyCollection<Guid> presentInvestigatorIds)
    {
        _investigatorsPresent.RemoveAll(presence => !presentInvestigatorIds.Contains(presence.InvestigatorId));
        var kept = _investigatorsPresent.Select(presence => presence.InvestigatorId).ToHashSet();
        _investigatorsPresent.AddRange(presentInvestigatorIds.Where(id => !kept.Contains(id)).Select(id => InvestigatorPresence.Create(Id, id)));
    }

    private static SceneFieldsOutcome ValidateFields(string title, string? location, out string trimmedTitle, out string trimmedLocation)
    {
        trimmedTitle = title.Trim();
        trimmedLocation = location?.Trim() ?? string.Empty;
        if (trimmedTitle.Length is 0 or > TitleMaxLength)
        {
            return SceneFieldsOutcome.InvalidTitle;
        }

        if (trimmedLocation.Length > LocationMaxLength)
        {
            return SceneFieldsOutcome.InvalidLocation;
        }

        return SceneFieldsOutcome.Accepted;
    }

    private static bool KeeperNotesAreValid(string? keeperNotes) =>
        keeperNotes is null || RichTextDocument.Validate(keeperNotes, RichTextProfile.SceneKeeperNotes) == RichTextOutcome.Accepted;

    private static SceneFieldsOutcome Validate(string title, string? location, string? keeperNotes, out string trimmedTitle, out string trimmedLocation)
    {
        var outcome = ValidateFields(title, location, out trimmedTitle, out trimmedLocation);
        return outcome != SceneFieldsOutcome.Accepted || KeeperNotesAreValid(keeperNotes)
            ? outcome
            : SceneFieldsOutcome.InvalidKeeperNotes;
    }
}
