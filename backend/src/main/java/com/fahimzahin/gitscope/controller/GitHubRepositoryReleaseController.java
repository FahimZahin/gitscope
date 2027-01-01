package com.fahimzahin.gitscope.controller;

import com.fahimzahin.gitscope.dto.RepositoryReleaseHistory;
import com.fahimzahin.gitscope.service.GitHubRepositoryReleaseService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/github/repositories")
public class GitHubRepositoryReleaseController {
    private final GitHubRepositoryReleaseService service;

    public GitHubRepositoryReleaseController(GitHubRepositoryReleaseService service) {
        this.service = service;
    }

    @GetMapping("/{owner}/{repository}/releases")
    public RepositoryReleaseHistory releases(@PathVariable("owner") String owner, @PathVariable("repository") String repository) {
        return service.getReleases(owner, repository);
    }
}
